"use client";

import useDemoMailbox from "@components/admin/hooks/useDemoMailbox";
import useDemoShare from "@components/admin/hooks/useDemoShare";
import AccessField from "@components/admin/list/AccessField";
import DemoMailboxLine from "@components/admin/list/DemoMailboxLine";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { MessageSquareText, RefreshCw } from "lucide-react";
import { useState } from "react";

import type { DemoAccount } from "@src/schemas/demoAccounts";

interface DemoAccessLineProps {
  account: DemoAccount;
  /** The panel's id, for the card's toggle to point at. */
  id?: string;
}

/**
 * A live demo account's access, folded out inside its card on desktop (PFA-344, PFA-347): the link,
 * the login and the password, each with its copy button, and the whole message to send. An account made before
 * passwords were kept offers a new one instead. Its mailbox comes below (PFA-351).
 */
const DemoAccessLine = ({ account, id }: DemoAccessLineProps) => {
  const text = useTranslations("admin");
  const { renewPassword } = useDemoAccounts();
  const [issued, setIssued] = useState<string | null>(null);
  const demoMailbox = useDemoMailbox({ accountId: account.id, mailbox: account.mailbox });
  const share = useDemoShare(account, { password: issued, mailbox: demoMailbox.mailbox });

  return (
    <div id={id}>
      <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] items-end gap-4 border-t border-line-soft bg-tile-panel px-4.5 pt-3.5 pb-4">
        {share.url && (
          <AccessField
            id={`demo-link-${account.id}`}
            label={text.credentials.link}
            value={share.url}
            onCopy={share.copyLink}
          />
        )}
        {share.login && (
          <AccessField
            id={`demo-login-${account.id}`}
            label={text.result.login}
            value={share.login}
            onCopy={share.copyLogin}
          />
        )}
        {share.password ? (
          <AccessField
            id={`demo-password-${account.id}`}
            label={text.result.password}
            value={share.password}
            onCopy={share.copyPassword}
          />
        ) : (
          <div className="flex flex-col gap-1.5">
            <span className="text-2xs font-medium uppercase tracking-caps text-ink-3">
              {text.result.password} · {text.credentials.passwordMissing}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="self-start"
              disabled={renewPassword.isPending}
              onClick={() => renewPassword.mutate(account.id, { onSuccess: ({ password }) => setIssued(password) })}
            >
              <RefreshCw />
              {text.actions.newPassword}
            </Button>
          </div>
        )}
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={!share.password}
          onClick={share.copyMessage}
        >
          <MessageSquareText />
          {text.actions.copyMessage}
        </Button>
      </div>
      <DemoMailboxLine
        accountId={account.id}
        demoMailbox={demoMailbox}
      />
    </div>
  );
};

export default DemoAccessLine;
