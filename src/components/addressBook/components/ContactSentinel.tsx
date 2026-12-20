import React, { useContext, useEffect, useState } from "react";
import { ShieldAlertIcon, ShieldCheckIcon, ShieldIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ipcRenderer } from "../../../electronBridge";
import { ContextApp } from "../../../context/ContextAppState";
import { useI18n } from "../../../i18n/i18n";
import routes from "../../../constants/routes.json";
import { useDiscreet } from "../../common/useDiscreet";
import { Card } from "../../ui/Card";
import Button from "../../ui/Button";
import Icon from "../../ui/Icon";
import TextField from "../../ui/TextField";
import { ServerChainNameEnum } from "../../appstate";
import { extractZnsName } from "../../../utils/zns";
import PrivateContactModal from "../../send/components/PrivateContactModal";
import type { PrivateContactStatus } from "../../send/privateContactIntent";
import styles from "./ContactSentinel.module.css";

type Contact = { name: string; kind: string };
type Summary = {
  kind: string;
  lastSuccess?: number;
  monitored: number;
  matches: number;
  attentionCount: number;
  contacts: Contact[];
  fixture?: boolean;
  signedUpdates?: number;
  migration?: {
    enrolled: number;
    legacy: number;
    unsupported: number;
    independenceRequired: number;
    addressChanges: number;
    privacyChanges: number;
  };
};

export default function ContactSentinel({ compact = false }: { compact?: boolean }) {
  const { currentWallet } = useContext(ContextApp);
  const chain = currentWallet?.chain_name;
  return currentWallet &&
    (chain === ServerChainNameEnum.testChainName || chain === ServerChainNameEnum.mainChainName) ? (
    <Overview key={`${chain}:${currentWallet.id}`} compact={compact} chain={chain} />
  ) : null;
}

function Overview({ compact, chain }: { compact: boolean; chain: ServerChainNameEnum }) {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const { discreet } = useDiscreet();
  const { openConfirmModal } = useContext(ContextApp);
  const [summary, setSummary] = useState<Summary>();
  const [selected, setSelected] = useState<{ name: string; status: PrivateContactStatus }>();
  const [limit, setLimit] = useState(0);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const bareName =
    extractZnsName(query) ?? (/^[a-z0-9]{1,62}$/i.test(query.trim()) ? query.trim().toLowerCase() : null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const state = (await ipcRenderer.invoke(
          "zns:sentinel",
          chain,
          !compact && !discreet,
          !compact && !discreet,
        )) as Summary | undefined;
        if (active) setSummary(state);
      } catch {
        if (active) setSummary(undefined);
      } finally {
        if (active) timer = setTimeout(refresh, 2_000);
      }
    };
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [chain, compact, discreet]);

  useEffect(() => {
    if (discreet) setSelected(undefined);
  }, [discreet]);

  if (chain === ServerChainNameEnum.mainChainName && !summary) return null;
  if (compact && (!summary?.monitored || discreet)) return null;
  const contacts = discreet ? [] : (summary?.contacts ?? []);
  const visible = Math.max(Math.min(summary?.attentionCount ?? 0, 3), limit);
  const kind = summary?.kind ?? "waiting";

  const inspect = async (name: string) => {
    try {
      const status: PrivateContactStatus = await ipcRenderer.invoke("zns:contact", chain, name);
      setSelected({ name, status });
      setError(false);
    } catch {
      setError(true);
    }
  };

  return (
    <Card className={styles.panel} aria-label={t("privateContacts.sentinel")}>
      <div className={styles.header}>
        <Icon icon={summary?.attentionCount ? ShieldAlertIcon : kind === "ready" ? ShieldCheckIcon : ShieldIcon} />
        <h2>{t("privateContacts.sentinel")}</h2>
        <span>
          {t(chain === ServerChainNameEnum.mainChainName ? "privateContacts.mainnet" : "privateContacts.testnet")}
        </span>
        {!!summary?.fixture && <span>{t("privateContacts.synthetic")}</span>}
      </div>
      <div className={styles.status}>
        <span role="status">{t(`privateContacts.${kind}`)}</span>
        {summary?.lastSuccess && (
          <span>
            {t("privateContacts.last-update", {
              seconds: Math.max(0, Math.floor((Date.now() - summary.lastSuccess) / 1000)),
            })}
          </span>
        )}
        <span>{t(summary?.fixture ? "privateContacts.fixture-transport" : "privateContacts.nym-transport")}</span>
      </div>
      {!compact && kind === "storage" && <p role="alert">{t("privateContacts.recovery-storage")}</p>}
      {!compact && !discreet && kind === "ready" && summary?.monitored === 0 && (
        <p>{t("privateContacts.recovery-empty")}</p>
      )}
      {!discreet && summary && (
        <div className={styles.metrics} aria-label={t("privateContacts.sentinel")}>
          <span>{t("privateContacts.monitored", { n: summary.monitored })}</span>
          {kind === "ready" && <span>{t("privateContacts.match-count", { n: summary.matches })}</span>}
          {kind === "ready" && <span>{t("privateContacts.attention-count", { n: summary.attentionCount })}</span>}
        </div>
      )}
      {compact ? (
        <Button variant="quiet" size="small" onClick={() => navigate(routes.ADDRESSBOOK)}>
          {t("privateContacts.open-sentinel")}
        </Button>
      ) : (
        <>
          {error && <div role="alert">{t("privateContacts.storage")}</div>}
          {!discreet && chain === ServerChainNameEnum.mainChainName && kind === "ready" && (
            <form
              className={styles.search}
              onSubmit={(event) => {
                event.preventDefault();
                if (bareName) void inspect(bareName);
              }}
            >
              <TextField
                label={t("privateContacts.local-name")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={68}
                autoComplete="off"
              />
              <Button type="submit" variant="secondary" size="small" disabled={!bareName}>
                {t("privateContacts.contact-details")}
              </Button>
            </form>
          )}
          {contacts.slice(0, visible).map(({ name, kind: status }) => (
            <div key={name} className={styles.contact}>
              <Icon
                icon={status === "matches" ? ShieldCheckIcon : ShieldAlertIcon}
                className={status === "matches" ? styles.match : styles.warning}
              />
              <div className={styles.description}>
                <span className={styles.name}>{name}.zec</span>
                <span>{t(`privateContacts.${status}`)}</span>
              </div>
              <Button
                variant="quiet"
                size="small"
                aria-label={t("privateContacts.contact-details-label", { name: `${name}.zec` })}
                onClick={() => void inspect(name)}
              >
                {t("privateContacts.contact-details")}
              </Button>
            </div>
          ))}
          {!discreet && summary?.migration && summary.monitored > 0 && (
            <details className={styles.migration}>
              <summary>{t("privateContacts.migration")}</summary>
              <p>{t("privateContacts.migration-detail")}</p>
              <dl>
                {kind === "ready" && (
                  <>
                    <dt>{t("privateContacts.migration-changed")}</dt>
                    <dd>{summary.migration.addressChanges}</dd>
                    <dt>{t("privateContacts.migration-independent")}</dt>
                    <dd>{summary.migration.independenceRequired}</dd>
                    <dt>{t("privateContacts.migration-legacy")}</dt>
                    <dd>{summary.migration.legacy}</dd>
                    <dt>{t("privateContacts.migration-unsupported")}</dt>
                    <dd>{summary.migration.unsupported}</dd>
                    <dt>{t("privateContacts.migration-privacy")}</dt>
                    <dd>{summary.migration.privacyChanges}</dd>
                  </>
                )}
                <dt>{t("privateContacts.migration-enrolled")}</dt>
                <dd>{summary.migration.enrolled}</dd>
                <dt>{t("privateContacts.migration-imported")}</dt>
                <dd>{summary.signedUpdates ?? 0}</dd>
              </dl>
            </details>
          )}
          {contacts.length > visible && (
            <Button variant="quiet" size="small" onClick={() => setLimit(visible + 10)}>
              {t("privateContacts.show-monitored")}
            </Button>
          )}
        </>
      )}
      {selected && !discreet && (
        <PrivateContactModal
          chain={chain}
          status={selected.status}
          name={selected.name}
          close={() => setSelected(undefined)}
          refreshContact={() => void inspect(selected.name)}
          verify={async (address) => {
            const ok = await ipcRenderer.invoke(
              "zns:verify",
              chain,
              selected.name,
              address,
              selected.status.current,
              selected.status.revision,
              language,
            );
            if (ok) setSelected(undefined);
            return !!ok;
          }}
          forget={
            selected.status.previous
              ? () => {
                  const { name } = selected;
                  setSelected(undefined);
                  openConfirmModal(t("privateContacts.forget"), t("privateContacts.forget-detail"), async () => {
                    try {
                      await ipcRenderer.invoke("zns:forget", chain, name);
                    } catch {
                      setError(true);
                    }
                  });
                }
              : undefined
          }
        />
      )}
    </Card>
  );
}
