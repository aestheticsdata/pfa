"use client";

import CopyField from "@components/admin/dialogs/CopyField";
import DemoMailboxFields from "@components/admin/dialogs/DemoMailboxFields";
import useDemoMailbox from "@components/admin/hooks/useDemoMailbox";
import useDemoShare from "@components/admin/hooks/useDemoShare";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { Copy, RefreshCw } from "lucide-react";
import { useState } from "react";

import type { DemoAccount } from "@src/schemas/demoAccounts";

interface DemoCredentialsSectionProps {
  /** A demo account that can still be used, as the admin list gives it. */
  account: DemoAccount;
}

/**
 * The access in the edit dialog (PFA-343, PFA-344): the link, the login and the password in full,
 * each with its copy button, and the whole message. An account made before passwords were kept
 * gets a new one here; the link is untouched. Its mailbox is there too (PFA-351).
 */
const DemoCredentialsSection = ({ account }: DemoCredentialsSectionProps) => {
  const text = useTranslations("admin");
  const { renewPassword } = useDemoAccounts();
  const [issued, setIssued] = useState<string | null>(null);
  const demoMailbox = useDemoMailbox({ accountId: account.id, mailbox: account.mailbox });
  const share = useDemoShare(account, { password: issued, mailbox: demoMailbox.mailbox });

  return (
    <section className="flex flex-col gap-4 border-b border-line-soft px-5.5 py-5.5">
      <h3 className="text-sm font-medium text-ink">{text.credentials.title}</h3>
      {share.url && (
        <CopyField
          id="demo-edit-link"
          label={text.result.link}
          value={share.url}
          copied={text.toasts.linkCopied}
          prominent
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {share.login && (
          <CopyField
            id="demo-edit-login"
            label={text.result.login}
            value={share.login}
            copied={text.toasts.loginCopied}
          />
        )}
        {share.password ? (
          <CopyField
            id="demo-edit-password"
            label={text.result.password}
            value={share.password}
            copied={text.toasts.passwordCopied}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <span className="text-sm text-ink-2">{text.result.password}</span>
            <Button
              type="button"
              variant="muted"
              className="self-start"
              disabled={renewPassword.isPending}
              onClick={() => renewPassword.mutate(account.id, { onSuccess: ({ password }) => setIssued(password) })}
            >
              <RefreshCw />
              {text.actions.newPassword}
            </Button>
          </div>
        )}
      </div>
      {!share.password && <p className="text-xs text-ink-3">{text.credentials.noPassword}</p>}
      {issued && <p className="text-xs text-ink-3">{text.credentials.renewed}</p>}
      {renewPassword.isError && (
        <p
          role="alert"
          className="text-xs text-neg"
        >
          {text.toasts.newPasswordFailed}
        </p>
      )}
      <DemoMailboxFields
        id="demo-edit-mailbox"
        demoMailbox={demoMailbox}
      />
      {share.password && (
        <Button
          type="button"
          variant="muted"
          className="self-start"
          onClick={share.copyMessage}
        >
          <Copy />
          {text.actions.copyMessage}
        </Button>
      )}
    </section>
  );
};

export default DemoCredentialsSection;
