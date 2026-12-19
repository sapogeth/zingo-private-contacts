import React, { useEffect, useState } from "react";
import { ipcRenderer } from "../../../electronBridge";
import { useI18n } from "../../../i18n/i18n";
import Button from "../../ui/Button";
import type { PrivateContactStatus } from "../privateContactIntent";
import styles from "./SendConfirmModal.module.css";

type Capability = {
  kind: string;
  shieldedReceivers: string[];
  transparentReceiver: string | null;
};

type Review = {
  token: string;
  update: {
    previous: string;
    destination: string;
    sequence: number;
    keyId: string;
    verifyMs: number;
    previousCapability: Capability;
    destinationCapability: Capability;
  };
};

type Props = {
  name: string;
  status: PrivateContactStatus;
  management?: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  accepted: (address: string) => void;
  refresh: () => void;
};

export default function SignedContactActions({ name, status, management, busy, setBusy, accepted, refresh }: Props) {
  const { t, language } = useI18n();
  const [key, setKey] = useState("");
  const [fingerprint, setFingerprint] = useState("");
  const [openEnrollment, setOpenEnrollment] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [review, setReview] = useState<Review>();
  const token = review?.token;
  useEffect(() => {
    if (!token) return undefined;
    return () => {
      void ipcRenderer.invoke("zns:cancel-update", token).catch(() => {});
    };
  }, [token]);
  const canImport = status.enrolled && status.kind === "changed";
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setNotice(undefined);
    try {
      await action();
    } catch {
      setNotice("storage");
    } finally {
      setBusy(false);
    }
  };
  const stage = () =>
    run(async () => {
      setReview(undefined);
      const result = await ipcRenderer.invoke("zns:stage-update", "test", name);
      if (result.ok) setReview(result);
      else if (result.error !== "update-canceled") setNotice(result.error);
    });
  const accept = () =>
    run(async () => {
      if (!review) return;
      const result = await ipcRenderer.invoke("zns:accept-update", "test", review.token, language);
      setReview(undefined);
      if (result.ok) accepted(review.update.destination);
      else if (result.error !== "update-canceled") setNotice(result.error);
    });
  const pin = () =>
    run(async () => {
      const saved = await ipcRenderer.invoke("zns:enroll-key", "test", name, key.trim(), fingerprint.trim(), language);
      if (saved) {
        setKey("");
        setFingerprint("");
        setOpenEnrollment(false);
        refresh();
      } else setNotice("pin-error");
    });
  const policy = () =>
    run(async () => {
      const applied = await ipcRenderer.invoke("zns:shielded-policy", "test", name, !status.shieldedOnly, language);
      if (applied) refresh();
    });

  if (!management && !canImport) return null;
  const updated = review?.update;
  const downgrade =
    updated &&
    updated.previousCapability.shieldedReceivers.length > 0 &&
    (!updated.destinationCapability.shieldedReceivers.length ||
      (!updated.previousCapability.transparentReceiver && updated.destinationCapability.transparentReceiver));

  return (
    <section className={styles.state} aria-label={t("privateContacts.signed-updates")}>
      {notice && (
        <div role="alert">{t(`privateContacts.${notice}`, { defaultValue: t("privateContacts.update-error") })}</div>
      )}
      {canImport && !review && (
        <Button variant="secondary" size="small" disabled={busy} onClick={() => void stage()}>
          {t("privateContacts.verify-signed-update")}
        </Button>
      )}
      {updated && (
        <>
          <strong role="status">{t("privateContacts.signature-verified")}</strong>
          {downgrade && <div role="alert">{t("privateContacts.privacy-warning")}</div>}
          {(updated.previous !== status.previous || updated.destination !== status.current) && (
            <>
              <div className={styles.addressCheck}>
                {t("privateContacts.previous")}
                <br />
                <code className={styles.addressCheckValue}>{updated.previous}</code>
              </div>
              <div className={styles.addressCheck}>
                {t("privateContacts.current")}
                <br />
                <code className={styles.addressCheckValue}>{updated.destination}</code>
              </div>
            </>
          )}
          <div>{t("privateContacts.update-sequence", { sequence: updated.sequence })}</div>
          <div>
            {t("privateContacts.destination-capability", {
              capability: t(`privateContacts.capability-${updated.destinationCapability.kind}`),
            })}
          </div>
          <Button variant="secondary" disabled={busy} onClick={() => void accept()}>
            {t("privateContacts.accept-update")}
          </Button>
        </>
      )}
      {management && !updated && (
        <>
          {status.fingerprint && (
            <div className={styles.addressCheck}>
              {t("privateContacts.pinned-fingerprint")}
              <br />
              <code className={styles.addressCheckValue}>{status.fingerprint}</code>
              <br />
              {t("privateContacts.update-sequence", { sequence: status.sequence ?? 0 })}
            </div>
          )}
          {status.kind === "matches" && (
            <Button variant="quiet" size="small" disabled={busy} onClick={() => setOpenEnrollment(!openEnrollment)}>
              {t(status.enrolled ? "privateContacts.replace-key" : "privateContacts.pin-key")}
            </Button>
          )}
          {status.previous && (
            <Button variant="quiet" size="small" disabled={busy} onClick={() => void policy()}>
              {t(
                status.shieldedOnly
                  ? "privateContacts.remove-shielded-requirement"
                  : "privateContacts.require-shielded",
              )}
            </Button>
          )}
          {openEnrollment && (
            <>
              <label className={styles.addressCheck}>
                {t("privateContacts.public-key")}
                <input
                  className={styles.addressCheckInput}
                  value={key}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={80}
                  onChange={(event) => setKey(event.target.value)}
                />
              </label>
              <label className={styles.addressCheck}>
                {t("privateContacts.independent-fingerprint")}
                <input
                  className={styles.addressCheckInput}
                  value={fingerprint}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={64}
                  onChange={(event) => setFingerprint(event.target.value)}
                />
              </label>
              <Button
                variant="secondary"
                disabled={busy || key.length !== 80 || fingerprint.length !== 64}
                onClick={() => void pin()}
              >
                {t("privateContacts.save-key")}
              </Button>
            </>
          )}
        </>
      )}
    </section>
  );
}
