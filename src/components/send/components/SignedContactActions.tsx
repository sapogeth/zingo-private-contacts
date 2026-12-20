import React, { useEffect, useState } from "react";
import { ipcRenderer } from "../../../electronBridge";
import { readQrFromImageFile } from "../../../utils/qrImage";
import { contactPublicKeyFromQr } from "../../../utils/contactKeyQr";
import { useI18n } from "../../../i18n/i18n";
import Button from "../../ui/Button";
import { ServerChainNameEnum } from "../../appstate";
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
  chain: ServerChainNameEnum;
  name: string;
  status: PrivateContactStatus;
  management?: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  accepted: (address: string) => void;
  refresh: () => void;
  onReviewReady: (ready: boolean) => void;
};

export default function SignedContactActions({
  chain,
  name,
  status,
  management,
  busy,
  setBusy,
  accepted,
  refresh,
  onReviewReady,
}: Props) {
  const { t, language } = useI18n();
  const [key, setKey] = useState("");
  const [fingerprint, setFingerprint] = useState("");
  const [openEnrollment, setOpenEnrollment] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [verifiedButBlocked, setVerifiedButBlocked] = useState(false);
  const [review, setReview] = useState<Review>();
  const token = review?.token;
  useEffect(() => {
    onReviewReady(!!token);
  }, [token, onReviewReady]);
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
    setVerifiedButBlocked(false);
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
      const result = await ipcRenderer.invoke("zns:stage-update", chain, name, language);
      if (result.ok) setReview(result);
      else if (result.error !== "update-canceled") {
        setNotice(result.error);
        setVerifiedButBlocked(result.error === "shielded-required" && result.signatureVerified === true);
      }
    });
  const accept = () =>
    run(async () => {
      if (!review) return;
      const result = await ipcRenderer.invoke("zns:accept-update", chain, review.token, language);
      setReview(undefined);
      if (result.ok) accepted(review.update.destination);
      else if (result.error !== "update-canceled") setNotice(result.error);
    });
  const importKey = (image: File | undefined) => {
    if (!image) return;
    void run(async () => {
      if (image.size > 4 * 1024 * 1024) {
        setNotice("qr-key-invalid");
        return;
      }
      const result = await readQrFromImageFile(image);
      const decoded = result.ok ? contactPublicKeyFromQr(result.text) : undefined;
      if (!decoded) {
        setNotice("qr-key-invalid");
        return;
      }
      setKey(decoded);
      setFingerprint("");
    });
  };
  const cleanFingerprint = fingerprint.replace(/\s/g, "");
  const pin = () =>
    run(async () => {
      const saved = await ipcRenderer.invoke("zns:enroll-key", chain, name, key.trim(), cleanFingerprint, language);
      if (saved) {
        setKey("");
        setFingerprint("");
        setOpenEnrollment(false);
        refresh();
      } else setNotice("pin-error");
    });
  const policy = () =>
    run(async () => {
      const applied = await ipcRenderer.invoke("zns:shielded-policy", chain, name, !status.shieldedOnly, language);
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
        <div role="alert" className={verifiedButBlocked ? styles.contactPrivacyWarning : undefined}>
          {verifiedButBlocked && <strong>{t("privateContacts.policy-blocked")}</strong>}
          {t(`privateContacts.${notice}`, { defaultValue: t("privateContacts.update-error") })}
          {verifiedButBlocked && (
            <>
              <p>{t("privateContacts.policy-pause")}</p>
              <p>{t("privateContacts.signature-verified")}</p>
            </>
          )}
        </div>
      )}
      {canImport && !review && (
        <Button variant="secondary" size="small" disabled={busy} onClick={() => void stage()}>
          {t("privateContacts.verify-signed-update")}
        </Button>
      )}
      {updated && (
        <>
          <strong role="status">{t("privateContacts.signature-verified")}</strong>
          <span>{t("privateContacts.signature-signed-by")}</span>
          <p>{t("privateContacts.update-ready")}</p>
          {downgrade && (
            <div className={styles.contactPrivacyWarning} role="alert">
              {t("privateContacts.privacy-warning")}
            </div>
          )}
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
          <details>
            <summary>{t("privateContacts.signature-details")}</summary>
            <code className={styles.addressCheckValue}>{updated.keyId}</code>
            <div>{t("privateContacts.update-sequence", { sequence: updated.sequence })}</div>
          </details>
          <div>
            {t("privateContacts.destination-capability", {
              capability: t(`privateContacts.capability-${updated.destinationCapability.kind}`),
            })}
          </div>
          <Button variant="primary" disabled={busy} onClick={() => void accept()}>
            {t("privateContacts.accept-update")}
          </Button>
        </>
      )}
      {management && !updated && (
        <>
          {status.fingerprint && (
            <details className={styles.addressCheck}>
              <summary>{t("privateContacts.key-details")}</summary>
              {t("privateContacts.pinned-fingerprint")}
              <br />
              <code className={styles.addressCheckValue}>{status.fingerprint}</code>
              <br />
              {t("privateContacts.update-sequence", { sequence: status.sequence ?? 0 })}
            </details>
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
              <p>{t("privateContacts.key-help")}</p>
              <p>{t("privateContacts.trust-explanation")}</p>
              <label className={styles.addressCheck}>
                {t("privateContacts.qr-key-import")}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={busy}
                  onChange={(event) => {
                    importKey(event.currentTarget.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <label className={styles.addressCheck}>
                {t("privateContacts.public-key")}
                <input
                  className={styles.addressCheckInput}
                  value={key}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={80}
                  onChange={(event) => {
                    setKey(event.target.value);
                    setFingerprint("");
                  }}
                />
              </label>
              <label className={styles.addressCheck}>
                {t("privateContacts.independent-fingerprint")}
                <input
                  className={styles.addressCheckInput}
                  value={fingerprint}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={80}
                  onChange={(event) => setFingerprint(event.target.value)}
                />
              </label>
              <Button
                variant="secondary"
                disabled={busy || key.length !== 80 || !/^[0-9a-f]{64}$/.test(cleanFingerprint)}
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
