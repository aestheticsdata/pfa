"use client";

import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { ADMIN_PATHS } from "@components/admin/config/demoActivity";
import useCopyToClipboard from "@components/admin/hooks/useCopyToClipboard";
import useDemoShare from "@components/admin/hooks/useDemoShare";
import DeleteDemoAccountButton from "@components/admin/list/DeleteDemoAccountButton";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { IconButton, iconButtonVariants } from "@components/shared/IconButton";
import useTranslations from "@i18n/useTranslations";
import { Activity, Copy, KeyRound, MessageSquareText, Pencil } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import type { DemoAccountRowProps } from "@components/admin/interfaces/demoAccountTypes";

/**
 * Copy the same link again (while the account can be used), its password and the whole message
 * (PFA-343), see its activity (PFA-339), edit the recipient info and lifetime, and delete the
 * account (PFA-340) until it is deleted.
 */
const DemoAccountActions = ({ account, name, onEdit }: DemoAccountRowProps) => {
  const text = useTranslations("admin");
  const { fetchLink } = useDemoAccounts();
  const copy = useCopyToClipboard();
  const { copyPassword, copyMessage } = useDemoShare(account);
  const usable = account.status === DEMO_STATUS.pending || account.status === DEMO_STATUS.active;

  const copyLink = async () => {
    try {
      await copy(await fetchLink(account.id), text.toasts.linkCopied);
    } catch {
      toast.error(text.toasts.linkUnavailable);
    }
  };

  return (
    <div className="flex justify-end gap-1.5">
      {usable && (
        <IconButton
          size={8}
          title={`${text.actions.copyLink} — ${name}`}
          onClick={copyLink}
        >
          <Copy />
        </IconButton>
      )}
      {usable && account.hasPassword && (
        <>
          <IconButton
            size={8}
            variant="ghost"
            title={`${text.actions.copyPassword} — ${name}`}
            onClick={() => copyPassword()}
          >
            <KeyRound />
          </IconButton>
          <IconButton
            size={8}
            variant="ghost"
            title={`${text.actions.copyMessage} — ${name}`}
            onClick={() => copyMessage()}
          >
            <MessageSquareText />
          </IconButton>
        </>
      )}
      <Link
        href={ADMIN_PATHS.activity(account.id)}
        title={`${text.actions.viewActivity} — ${name}`}
        aria-label={`${text.actions.viewActivity} — ${name}`}
        className={iconButtonVariants({ size: 8, variant: "ghost" })}
      >
        <Activity />
      </Link>
      <IconButton
        size={8}
        variant="ghost"
        title={`${text.actions.edit} — ${name}`}
        onClick={() => onEdit(account)}
      >
        <Pencil />
      </IconButton>
      {account.status !== DEMO_STATUS.deleted && (
        <DeleteDemoAccountButton
          account={account}
          name={name}
        />
      )}
    </div>
  );
};

export default DemoAccountActions;
