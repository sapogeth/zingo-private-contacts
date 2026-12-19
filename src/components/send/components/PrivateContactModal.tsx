import React, { useState } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { useI18n } from "../../../i18n/i18n";
import Button from "../../ui/Button";
import Icon from "../../ui/Icon";
import { Modal } from "../../ui/Modal";
import type { PrivateContactStatus } from "../privateContactIntent";
import styles from "./SendConfirmModal.module.css";

type Props = {
  status: PrivateContactStatus;
  name?: string;
  close: () => void;
  verify: (address: string) => Promise<boolean>;
};

export default function PrivateContactModal({ status, name, close, verify }: Props) {
  const { t } = useI18n();
  const [separateCheck, setSeparateCheck] = useState(false);
  const [address, setAddress] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const canVerify = !!name && !!status.current;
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
              variant="primary"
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
        <Icon icon={TriangleAlertIcon} size="lg" />
        {name && <strong>{name}.zec</strong>}
        {status.previous && (
          <div>
            {t("privateContacts.previous")}
            <br />
            <code style={{ overflowWrap: "anywhere" }}>{status.previous}</code>
          </div>
        )}
        {status.current && (
          <div>
            {t("privateContacts.current")}
            <br />
            <code style={{ overflowWrap: "anywhere" }}>{status.current}</code>
          </div>
        )}
        {status.syncedAt && (
          <div>
            {t(status.fixture ? "privateContacts.fixture-source" : "privateContacts.source", {
              time: new Date(status.syncedAt).toLocaleTimeString(),
            })}
          </div>
        )}
        {separateCheck && (
          <label>
            {t("privateContacts.instructions")}
            <input
              aria-label={t("privateContacts.independent")}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              maxLength={512}
              style={{ display: "block", width: "100%" }}
            />
          </label>
        )}
        {failed && <div role="alert">{t("privateContacts.verify-error")}</div>}
      </div>
    </Modal>
  );
}
