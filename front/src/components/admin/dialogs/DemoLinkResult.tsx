"use client";

import CopyField from "@components/admin/dialogs/CopyField";
import DemoMailboxFields from "@components/admin/dialogs/DemoMailboxFields";
import { demoLinkUrl, formatHours } from "@components/admin/helpers/demoAccountDisplay";
import useCopyToClipboard from "@components/admin/hooks/useCopyToClipboard";
import useDemoMailbox from "@components/admin/hooks/useDemoMailbox";
import { Button } from "@components/ui/button";
import { DialogFooter } from "@components/ui/dialog";
import useTranslations from "@i18n/useTranslations";
import { Check, Copy, Info } from "lucide-react";

import type { GeneratedDemoAccount } from "@src/schemas/demoAccounts";

interface DemoLinkResultProps {
  generated: GeneratedDemoAccount;
  name: string;
  onDone: () => void;
}

/**
 * The generated account (PFA-337, screen 03): the link in one click, the login and the password,
 * each with its copy button, and the whole message ready to paste; all can be copied again later (PFA-343).
 * Its mailbox comes with them, or the button to ask for it (PFA-351).
 */
const DemoLinkResult = ({ generated, name, onDone }: DemoLinkResultProps) => {
  const text = useTranslations("admin");
  const copy = useCopyToClipboard();
  const { login, password, account } = generated;
  const demoMailbox = useDemoMailbox({ accountId: account.id, mailbox: generated.mailbox });
  const url = demoLinkUrl(generated.path);
  const message = text.result.message({
    url,
    login,
    password,
    duration: formatHours(account.lifetimeHours, text.duration),
    mailbox: demoMailbox.mailbox,
  });

  return (
    <>
      <div className="flex flex-col gap-4.5 px-5.5 py-5.5">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-bg text-accent-strong">
            <Check className="size-4" />
          </span>
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium text-ink">{text.result.ready(name)}</p>
            <p className="text-xs text-ink-3">{text.result.validity}</p>
          </div>
        </div>

        <CopyField
          id="demo-result-link"
          label={text.result.link}
          value={url}
          copied={text.toasts.linkCopied}
          prominent
        />

        <div className="flex items-center gap-3 text-2xs uppercase tracking-caps text-ink-4">
          <span className="h-px flex-1 bg-line-soft" />
          {text.result.credentials}
          <span className="h-px flex-1 bg-line-soft" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <CopyField
            id="demo-result-login"
            label={text.result.login}
            value={login}
            copied={text.toasts.loginCopied}
          />
          <CopyField
            id="demo-result-password"
            label={text.result.password}
            value={password}
            copied={text.toasts.passwordCopied}
          />
        </div>

        <DemoMailboxFields
          id="demo-result-mailbox"
          demoMailbox={demoMailbox}
        />

        <p className="flex items-start gap-2.5 rounded-md bg-surface-hi px-3.5 py-3 text-xs text-ink-3">
          <Info className="mt-px size-3.5 shrink-0 text-exc" />
          <span>
            {text.form.info} {text.result.passwordAgain}
          </span>
        </p>
      </div>

      <DialogFooter className="border-t border-line-soft px-5.5 py-4">
        <Button
          variant="muted"
          onClick={() => copy(message, text.toasts.messageCopied)}
        >
          <Copy />
          {text.actions.copyMessage}
        </Button>
        <Button
          variant="primary"
          onClick={onDone}
        >
          {text.actions.done}
        </Button>
      </DialogFooter>
    </>
  );
};

export default DemoLinkResult;
