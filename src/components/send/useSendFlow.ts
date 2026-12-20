import { useContext, useEffect, useRef, useState } from "react";
import { AddressKindEnum, ServerChainNameEnum, ToAddrClass } from "../appstate";
import { MAX_RECIPIENTS } from "../appstate/classes/SendPageStateClass";
import { ContextApp } from "../../context/ContextAppState";
import { ipcRenderer, native } from "../../electronBridge";
import { useI18n } from "../../i18n/i18n";
import Utils from "../../utils/utils";
import { userFacingError } from "../../utils/userFacingError";
import { scanPending } from "../../utils/scanPending";
import SendManyJsonType from "./components/SendManyJSONType";
import RecipientStatusType from "./components/RecipientStatusType";
import { recipientsToSendManyJSON } from "./components/getSendManyJSON";
import {
  namedPaymentOutputs,
  PrivateContactIntent,
  PrivateContactReview,
  PrivateContactStatus,
} from "./privateContactIntent";
import { extractZnsName } from "../../utils/zns";

export const ZATS_PER_ZEC: number = 10 ** 8;

// Long enough that typing an amount does not ask the wallet for a proposal on
// every keystroke.
const FEE_QUOTE_DEBOUNCE_MS: number = 300;
/** How long, and how many times, a fee quote that fails while zingolib scans a new block waits to be asked again. */
const FEE_SCAN_WAIT_MS: number = 2_500;
const FEE_SCAN_WAITS: number = 12;

export const toZats = (amount: number): number => (Number.isFinite(amount) ? Math.round(amount * ZATS_PER_ZEC) : 0);

const trimSpendable = (value: number): number => {
  const trimmed: number = Number(Utils.maxPrecisionTrimmed(value));
  return trimmed < 0 ? 0 : trimmed;
};

/**
 * What the wallet can send to `address`, fee included. With no address yet
 * there is nothing to price a fee against, so it is the spendable balance.
 */
async function calculateSpendable(
  address: string,
  totalSpendableBalance: number,
): Promise<{ spendable: number; error: string }> {
  // transparent funds are not spendable.
  if (!address) {
    return { spendable: trimSpendable(totalSpendableBalance), error: "" };
  }
  try {
    const result: string = await native.get_spendable_balance_with_address(address);
    if (!result) {
      return { spendable: 0, error: "" };
    }
    const resultJSON = JSON.parse(result);
    const spendable: number = resultJSON.spendable_balance ? resultJSON.spendable_balance / ZATS_PER_ZEC : 0;
    return { spendable: trimSpendable(spendable), error: "" };
  } catch (error: any) {
    // Two audiences, two messages. The console keeps the context — which of
    // this screen's calls failed — because that is what a bug report needs.
    // The screen gets the wallet's own last clause, because the layers in
    // front of it describe how the renderer reaches the wallet and say
    // nothing about the user's money.
    console.error(`Critical Error calculate spendable ${error}`);
    return { spendable: 0, error: userFacingError(error) };
  }
}

/** The fee of the one transaction that pays every recipient. */
async function calculateSendFee(toaddrs: ToAddrClass[]): Promise<{ fee: number; error: string }> {
  if (toaddrs.some((row) => !!row.znsAlias)) return { fee: 0, error: "" };
  try {
    const sendJson: SendManyJsonType[] = recipientsToSendManyJSON(toaddrs);
    // Proposing is how the fee is asked for, and zingolib stores the proposal
    // it answers with — see the `clear_proposal` in the finally.
    const result: string = await native.send(JSON.stringify(sendJson));
    if (!result) {
      return { fee: 0, error: "" };
    }
    const resultJSON = JSON.parse(result);
    if (resultJSON.error) {
      return { fee: 0, error: resultJSON.error };
    }
    return { fee: resultJSON.fee ? resultJSON.fee / ZATS_PER_ZEC : 0, error: "" };
  } catch (error: any) {
    console.error(`Critical Error calculate send fee ${error}`);
    return { fee: 0, error: userFacingError(error) };
  } finally {
    // The proposal this quote stored, and the sync pause it holds, are dropped
    // as soon as the fee has been read. The Send button proposes again when it
    // is pressed; this one was only ever a question.
    try {
      await native.clear_proposal();
    } catch (error) {
      console.error(`Error clearing the send quote proposal ${error}`);
    }
  }
}

// A quote is harmless, a send is not. A row with no amount and no memo pays a
// fee to deliver nothing — far more often a form left half filled than a
// choice — so Send waits for one or the other.
export const rowCarriesSomething = (r: ToAddrClass): boolean => r.amount > 0 || !!(r.memo || r.memoReplyTo);

type SendFlowArgs = {
  rows: ToAddrClass[];
  /** Each row's own verdict, keyed by the row's id. */
  rowStatuses: { [id: number]: RecipientStatusType };
  /** Updates the form after the user explicitly verifies an address. */
  replaceRows: (rows: ToAddrClass[]) => void;
  sendTransaction: (sendJson: SendManyJsonType[], intent?: PrivateContactIntent) => Promise<string>;
};

/**
 * Everything about a send that is not its form: what can be spent, the fee of
 * the batch, what stops it, the local address verification, and the send itself. The Send screen and the Dashboard's Quick
 * send both run through it, with the same confirmation.
 */
export function useSendFlow({ rows, rowStatuses, replaceRows, sendTransaction }: SendFlowArgs) {
  const { t, language } = useI18n();
  const { totalBalance, currentWallet, mixnetView } = useContext(ContextApp);
  const serverChainName: ServerChainNameEnum = currentWallet
    ? currentWallet.chain_name
    : ServerChainNameEnum.mainChainName;

  const [sendFee, setSendFee] = useState<number>(0);
  const [sendFeeError, setSendFeeError] = useState<string>("");
  const [spendableError, setSpendableError] = useState<string>("");
  const [totalAmountAvailable, setTotalAmountAvailable] = useState<number>(0);
  const [modalIsOpen, setModalIsOpen] = useState<boolean>(false);
  const [checkingNames, setCheckingNames] = useState(false);
  const [contactIssue, setContactIssue] = useState<{ status: PrivateContactStatus; name?: string; form: string }>();
  const [namedReview, setNamedReview] = useState<{
    intent: PrivateContactIntent;
    fee: number;
    form: string;
    pools?: string[];
    testnetPreview?: boolean;
  }>();
  const reviewBusy = useRef(false);
  const hasNames = rows.some((row) => !!row.znsAlias);
  const form = JSON.stringify([currentWallet?.id, serverChainName, rows]);
  const latestForm = useRef(form);
  latestForm.current = form;

  // Asked about the first recipient whose address the wallet recognises: what
  // can be sent depends on where it goes, since a transparent destination
  // prices its fee differently. Keyed on that address alone, so typing amounts
  // does not refetch it.
  const spendableAddress: string =
    rows.find((r: ToAddrClass) => !r.znsAlias && rowStatuses[r.id]?.addressKind !== undefined)?.to ?? "";

  /** The last maximum read for an address while zingolib had nothing left to scan. */
  const spendableAtTip = useRef<{ address: string; spendable: number }>({ address: "", spendable: 0 });
  useEffect(() => {
    let cancelled: boolean = false;
    (async () => {
      const { spendable, error } = await calculateSpendable(spendableAddress, totalBalance.totalSpendableBalance);
      const settled: boolean = (!error && spendable > 0) || !spendableAddress || !(await scanPending());
      if (cancelled) return;
      if (settled) {
        if (!error) spendableAtTip.current = { address: spendableAddress, spendable };
        setTotalAmountAvailable(spendable);
        setSpendableError(error);
        return;
      }
      const held = spendableAtTip.current;
      setTotalAmountAvailable(
        held.address === spendableAddress && held.spendable > 0
          ? held.spendable
          : trimSpendable(totalBalance.totalSpendableBalance),
      );
      setSpendableError("");
    })();
    return () => {
      cancelled = true;
    };
  }, [spendableAddress, totalBalance.totalSpendableBalance]);

  const totalZats: number = rows.reduce((sum: number, r: ToAddrClass) => sum + toZats(r.amount), 0);
  const totalAmount: number = totalZats / ZATS_PER_ZEC;
  const allRowsValid: boolean = rows.every((r: ToAddrClass) => rowStatuses[r.id]?.valid === true);
  // zip321 allows a zero-valued shielded output — a memo with no money in it is
  // a message — but refuses a zero-valued transparent one: "zero-valued
  // transparent outputs are disallowed by consensus". So the fee is quoted as
  // soon as the addresses are valid, except while a transparent recipient is
  // still at zero, where quoting would only bring that error back on the
  // keystroke that finished the address.
  const rowQuotable = (r: ToAddrClass): boolean => {
    if (r.amount > 0) {
      return true;
    }
    const kind: AddressKindEnum | undefined = rowStatuses[r.id]?.addressKind;
    return (
      r.amount === 0 &&
      !rowStatuses[r.id]?.publicReceiver &&
      (kind === AddressKindEnum.sapling || kind === AddressKindEnum.unified)
    );
  };
  const overCap: boolean = rows.length > MAX_RECIPIENTS;
  const batchOverSpendable: boolean = totalZats > toZats(totalAmountAvailable);
  const quotable: boolean =
    !hasNames && allRowsValid && rows.every(rowQuotable) && !overCap && !batchOverSpendable && !spendableError;

  // One quote for the whole batch, because the fee belongs to the transaction
  // rather than to any recipient. Cleared before the wait, so the Send button
  // never offers a fee quoted for a batch that has changed since.
  //
  // Only what the fee depends on asks again: who is paid and how much. ZIP 317
  // counts inputs and outputs, and every shielded output carries a memo field
  // whether it is filled or not, so typing a memo changes nothing. Keyed on the
  // whole batch it did, and the fee blinked out and back on every keystroke.
  const feeQuoteKey: string = JSON.stringify(rows.map((r: ToAddrClass) => [r.to, r.amount]));
  const latestToaddrs = useRef<ToAddrClass[]>(rows);
  latestToaddrs.current = rows;
  useEffect(() => {
    setSendFee(0);
    setSendFeeError("");
    if (!quotable) return;
    let cancelled: boolean = false;
    const timer = setTimeout(async () => {
      let { fee, error } = await calculateSendFee(latestToaddrs.current);
      for (let wait = 0; error && wait < FEE_SCAN_WAITS && !cancelled && (await scanPending()); wait++) {
        await new Promise((resolve) => setTimeout(resolve, FEE_SCAN_WAIT_MS));
        if (cancelled) return;
        ({ fee, error } = await calculateSendFee(latestToaddrs.current));
      }
      if (cancelled) return;
      setSendFee(fee);
      setSendFeeError(error);
    }, FEE_QUOTE_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [feeQuoteKey, quotable]);

  const resetQuote = () => {
    setSendFee(0);
    setSendFeeError("");
  };

  // One line for what stops the batch as a whole. A row's own problem stays on
  // the row; this is for the ones no single row is to blame for.
  let batchError: string = "";
  if (overCap) {
    batchError = t("sendscreen.over-cap", { max: MAX_RECIPIENTS, n: rows.length - MAX_RECIPIENTS });
  } else if (spendableError) {
    batchError = spendableError;
  } else if (rows.length > 1 && allRowsValid && batchOverSpendable) {
    batchError = t("sendscreen.over-spendable");
  } else if (sendFeeError) {
    batchError = sendFeeError;
  }

  const priced: boolean = sendFee > 0 && !sendFeeError;
  const pricing: boolean = quotable && !priced && !sendFeeError;
  const totalWithFee: number = (totalZats + toZats(sendFee)) / ZATS_PER_ZEC;
  const canSend: boolean = quotable && sendFee > 0 && !sendFeeError && rows.every(rowCarriesSomething);
  const namedReady =
    hasNames &&
    !overCap &&
    rows.every((r) => rowCarriesSomething(r) && (!!r.znsAlias || rowStatuses[r.id]?.valid === true));
  const canReview =
    !checkingNames &&
    ((canSend && !mixnetView.sendBlocked) ||
      (namedReady && (!mixnetView.sendBlocked || mixnetView.localFixture === true)));

  const openModal = async () => {
    if (reviewBusy.current) return;
    if (!hasNames) {
      setModalIsOpen(true);
      return;
    }
    reviewBusy.current = true;
    setCheckingNames(true);
    try {
      const outputs = namedPaymentOutputs(rows);
      const answer: PrivateContactReview = await ipcRenderer.invoke("zns:review", serverChainName, outputs);
      if (latestForm.current !== form) return;
      if (!answer.ok) {
        setContactIssue({ status: answer.status, name: answer.name, form });
        return;
      }
      setNamedReview({
        intent: { chain: serverChainName, token: answer.token, outputs },
        form,
        fee: answer.fee,
        pools: answer.pools,
        testnetPreview: answer.testnetPreview,
      });
      setModalIsOpen(true);
    } catch (error) {
      if (latestForm.current === form) {
        const message = error instanceof Error ? error.message : "";
        const kind =
          ["disabled", "storage", "shielded-required", "unknown-capability", "unsupported-address"].find((key) =>
            message.endsWith(key),
          ) ?? "proposal";
        setContactIssue({ status: { kind }, form });
      }
    } finally {
      reviewBusy.current = false;
      setCheckingNames(false);
    }
  };

  const closeModal = () => {
    if (namedReview) void ipcRenderer.invoke("zns:cancel", namedReview.intent.token).catch(() => {});
    setNamedReview(undefined);
    setContactIssue(undefined);
    setModalIsOpen(false);
  };

  const applyTrustedContactAddress = (address: string): boolean => {
    const name = contactIssue?.name;
    if (!name || !contactIssue || latestForm.current !== contactIssue.form) return false;
    replaceRows(rows.map((row) => (extractZnsName(row.znsAlias) === name ? { ...row, to: address } : row)));
    closeModal();
    return true;
  };

  const verifyContact = async (address: string): Promise<boolean> => {
    const name = contactIssue?.name;
    if (!name || !contactIssue || latestForm.current !== contactIssue.form) return false;
    const accepted =
      contactIssue.status.kind === "recipient-changed" ||
      (await ipcRenderer.invoke(
        "zns:verify",
        serverChainName,
        name,
        address,
        contactIssue.status.current,
        contactIssue.status.revision,
        language,
      ));
    return !!accepted && applyTrustedContactAddress(address);
  };

  const sendReviewedPayment = async (sendJson: SendManyJsonType[]): Promise<string> => {
    if (!hasNames && !namedReview) return sendTransaction(sendJson);
    if (namedReview?.intent.chain === ServerChainNameEnum.mainChainName) {
      throw new Error(t("privateContacts.mainnet-preview"));
    }
    if (namedReview?.testnetPreview) throw new Error(t("privateContacts.testnet-preview"));
    if (
      !namedReview ||
      namedReview.form !== latestForm.current ||
      JSON.stringify(sendJson) !== JSON.stringify(namedReview.intent.outputs.map(({ name, ...output }) => output))
    ) {
      throw new Error(t("privateContacts.stale-review"));
    }
    try {
      return await sendTransaction(sendJson, namedReview.intent);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.endsWith("stale-review")) throw new Error(t("privateContacts.stale-review"));
      if (message.endsWith("shielded-required")) throw new Error(t("privateContacts.shielded-required"));
      if (message.endsWith("not-authorized")) throw new Error(t("send.not-authorized"));
      throw new Error(t("privateContacts.send-error"));
    }
  };

  return {
    serverChainName,
    totalAmountAvailable,
    sendFee: namedReview ? namedReview.fee / ZATS_PER_ZEC : sendFee,
    totalZats,
    totalAmount,
    totalWithFee,
    allRowsValid,
    overCap,
    batchOverSpendable,
    quotable,
    priced,
    pricing,
    canSend,
    canReview,
    batchError,
    resetQuote,
    checkingNames,
    modalIsOpen,
    openModal,
    closeModal,
    contactIssue: contactIssue?.form === form ? contactIssue : undefined,
    verifyContact,
    applyTrustedContactAddress,
    namedReview: !!namedReview,
    mainnetPreview: namedReview?.intent.chain === ServerChainNameEnum.mainChainName,
    testnetPreview: namedReview?.testnetPreview,
    selectedPools: namedReview?.pools,
    sendReviewedPayment,
  };
}
