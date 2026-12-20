import React, { useEffect, useRef, useState } from "react";
import { ShieldCheckIcon, TriangleAlertIcon } from "lucide-react";
import { useI18n } from "../../../i18n/i18n";
import Button from "../../ui/Button";
import Icon from "../../ui/Icon";
import { Modal } from "../../ui/Modal";
import type { PrivateContactStatus } from "../privateContactIntent";
import SignedContactActions from "./SignedContactActions";
import styles from "./SendConfirmModal.module.css";
import { ServerChainNameEnum } from "../../appstate";

type Props = {
  chain: ServerChainNameEnum;
  status: PrivateContactStatus;
  name?: string;
  close: () => void;
  verify: (address: string) => Promise<boolean>;
  forget?: () => void;
  signedAccepted?: (address: string) => void;
  refreshContact?: () => void;
};

export default function PrivateContactModal({
  chain,
  status,
  name,
  close,
  verify,
  forget,
  signedAccepted,
  refreshContact,
}: Props) {
  const { t } = useI18n();
  const [separateCheck, setSeparateCheck] = useState(false);
  const [address, setAddress] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewReady, setReviewReady] = useState(false);
  const independentInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (separateCheck) independentInput.current?.focus();
  }, [separateCheck]);
  const canVerify =
    !!name &&
    !!status.current &&
    ["unverified", "matches", "changed", "restored", "recipient-changed"].includes(status.kind);
  const useVerified = status.kind === "recipient-changed";

  const submit = async () => {
    setBusy(true);
    try {
      setFailed(!(await verify(useVerified ? status.current! : address.trim())));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen
      dismissible={!busy}
      title={t(`privateContacts.${status.kind}`, { defaultValue: t("privateContacts.proposal") })}
      onClose={close}
      footer={
        <>
          <Button variant="quiet" onClick={close} disabled={busy}>
            {t("cancel")}
          </Button>
          {canVerify && (
            <Button
              variant={reviewReady ? "secondary" : "primary"}
              disabled={busy || (separateCheck && !address.trim())}
              onClick={useVerified || separateCheck ? submit : () => setSeparateCheck(true)}
            >
              {t(
                useVerified
                  ? "privateContacts.use-verified"
                  : separateCheck
                    ? "privateContacts.save"
                    : "privateContacts.verify",
              )}
            </Button>
          )}
        </>
      }
    >
      <div className={styles.state}>
        <Icon icon={status.kind === "matches" ? ShieldCheckIcon : TriangleAlertIcon} size="lg" />
        <span>
          {t(chain === ServerChainNameEnum.mainChainName ? "privateContacts.mainnet" : "privateContacts.testnet")}
        </span>
        {name && <strong>{name}.zec</strong>}
        {["changed", "restored"].includes(status.kind) && (
          <div className={styles.stateText}>{t(`privateContacts.${status.kind}-detail`)}</div>
        )}
        {status.previous && (
          <div className={styles.addressCheck}>
            {t("privateContacts.previous")}
            <br />
            <code className={styles.addressCheckValue}>{status.previous}</code>
          </div>
        )}
        {status.current && (
          <div className={styles.addressCheck}>
            {t("privateContacts.current")}
            <br />
            <code className={styles.addressCheckValue}>{status.current}</code>
          </div>
        )}
        {status.previous && typeof status.shieldedOnly === "boolean" && (
          <p>
            {t(status.enrolled ? "privateContacts.pinned-state" : "privateContacts.manual-state")} ·{" "}
            {t(status.shieldedOnly ? "privateContacts.shielded-state" : "privateContacts.flexible-state")}
          </p>
        )}
        {(status.lastSuccess || status.syncedAt) && (
          <div>
            {t("privateContacts.last-successful-refresh", {
              time: new Date((status.lastSuccess ?? status.syncedAt)!).toLocaleString(),
            })}
          </div>
        )}
        {!status.current && status.previous && <div>{t("privateContacts.unavailable-reference")}</div>}
        {(status.verifiedAt || !!status.history?.length) && (
          <details>
            <summary>{t("privateContacts.verification-details")}</summary>
            {status.verifiedAt && (
              <p>{t("privateContacts.verified-at", { time: new Date(status.verifiedAt).toLocaleString() })}</p>
            )}
            {status.verificationMethod && <p>{t(`privateContacts.history-${status.verificationMethod}`)}</p>}
            {!!status.history?.length && (
              <>
                <p>{t("privateContacts.history-scope")}</p>
                <ol aria-label={t("privateContacts.history-title")}>
                  {status.history.map((event, index) => (
                    <li key={`${event.at}:${index}`}>
                      <strong>{t(`privateContacts.history-${event.kind}`)}</strong>
                      {" · "}
                      <time dateTime={new Date(event.at).toISOString()}>{new Date(event.at).toLocaleString()}</time>
                      {event.address && <div className={styles.addressCheckValue}>{event.address}</div>}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </details>
        )}
        {separateCheck && (
          <label className={styles.addressCheck}>
            {t("privateContacts.instructions")}
            <input
              ref={independentInput}
              aria-label={t("privateContacts.independent")}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              maxLength={512}
              className={styles.addressCheckInput}
            />
          </label>
        )}
        {failed && <div role="alert">{t("privateContacts.verify-error")}</div>}
        {name && (
          <SignedContactActions
            chain={chain}
            name={name}
            status={status}
            management={!!refreshContact}
            busy={busy}
            setBusy={setBusy}
            accepted={signedAccepted ?? close}
            refresh={refreshContact ?? close}
            onReviewReady={setReviewReady}
          />
        )}
        {forget && (
          <Button variant="dangerText" size="small" onClick={forget} disabled={busy}>
            {t("privateContacts.forget")}
          </Button>
        )}
      </div>
    </Modal>
  );
}
