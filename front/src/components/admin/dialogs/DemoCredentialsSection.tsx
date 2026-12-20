"use client";

import CopyField from "@components/admin/dialogs/CopyField";
import useDemoShare from "@components/admin/hooks/useDemoShare";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { Copy, KeyRound, RefreshCw } from "lucide-react";
import { useState } from "react";

import type { DemoAccount, DemoCredentials } from "@src/schemas/demoAccounts";

interface DemoCredentialsSectionProps {
  /** A demo account that can still be used, with its login. */
  account: DemoAccount;
  login: string;
}

/**
 * The credentials in the edit dialog (PFA-343): the login, the password and the whole message to
 * copy again. An account made before passwords were kept gets a new one here; the link is untouched.
 */
const DemoCredentialsSection = ({ account, login }: DemoCredentialsSectionProps) => {
  const text = useTranslations("admin");
  const { renewPassword } = useDemoAccounts();
  const { copyPassword, copyMessage } = useDemoShare(account);
  const [renewed, setRenewed] = useState<DemoCredentials | null>(null);
  const hasPassword = account.hasPassword || renewed !== null;

  return (
    <section className="flex flex-col gap-3 border-b border-line-soft px-5.5 py-5.5">
      <h3 className="text-sm font-medium text-ink">{text.credentials.title}</h3>
      <CopyField
        id="demo-edit-login"
        label={text.result.login}
        value={login}
        copied={text.toasts.loginCopied}
      />
      {renewed && (
        <CopyField
          id="demo-edit-password"
          label={text.result.password}
          value={renewed.password}
          copied={text.toasts.passwordCopied}
        />
      )}
      {hasPassword ? (
        <div className="flex flex-wrap gap-2">
          {!renewed && (
            <Button
              type="button"
              variant="muted"
              onClick={() => copyPassword()}
            >
              <KeyRound />
              {text.actions.copyPassword}
            </Button>
          )}
          <Button
            type="button"
            variant="muted"
            onClick={() => copyMessage(renewed ?? undefined)}
          >
            <Copy />
            {text.actions.copyMessage}
          </Button>
        </div>
      ) : (
        <>
          <p className="text-xs text-ink-3">{text.credentials.noPassword}</p>
          <Button
            type="button"
            variant="muted"
            className="self-start"
            disabled={renewPassword.isPending}
            onClick={() => renewPassword.mutate(account.id, { onSuccess: setRenewed })}
          >
            <RefreshCw />
            {text.actions.newPassword}
          </Button>
        </>
      )}
      {renewed && <p className="text-xs text-ink-3">{text.credentials.renewed}</p>}
      {renewPassword.isError && (
        <p
          role="alert"
          className="text-xs text-neg"
        >
          {text.toasts.newPasswordFailed}
        </p>
      )}
    </section>
  );
};

export default DemoCredentialsSection;
