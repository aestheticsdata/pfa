"use client";

import useDemoShare from "@components/admin/hooks/useDemoShare";
import AccessField from "@components/admin/list/AccessField";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { MessageSquareText, RefreshCw } from "lucide-react";
import { useState } from "react";

import type { DemoAccount } from "@src/schemas/demoAccounts";

interface DemoAccessLineProps {
  account: DemoAccount;
}

/**
 * A live demo account's access, in full under its row on desktop (PFA-344): the link, the login and
 * the password, each with its copy button, and the whole message to send. An account made before
 * passwords were kept offers a new one instead.
 */
const DemoAccessLine = ({ account }: DemoAccessLineProps) => {
  const text = useTranslations("admin");
  const { renewPassword } = useDemoAccounts();
  const [issued, setIssued] = useState<string | null>(null);
  const share = useDemoShare(account, issued);

  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_auto] items-end gap-4 rounded-lg bg-surface-hi px-4 py-3">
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
          <span className="text-2xs uppercase tracking-caps text-ink-4">
            {text.result.password} · {text.credentials.passwordMissing}
          </span>
          <Button
            type="button"
            size="sm"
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
  );
};

export default DemoAccessLine;
