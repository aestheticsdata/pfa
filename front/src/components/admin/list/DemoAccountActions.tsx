"use client";

import { ADMIN_PATHS } from "@components/admin/config/demoActivity";
import { isEnded } from "@components/admin/helpers/demoAccountDisplay";
import useDemoShare from "@components/admin/hooks/useDemoShare";
import DeleteDemoAccountButton from "@components/admin/list/DeleteDemoAccountButton";
import { IconButton, iconButtonVariants } from "@components/shared/IconButton";
import useTranslations from "@i18n/useTranslations";
import { Activity, Copy, KeyRound, MessageSquareText, Pencil } from "lucide-react";
import Link from "next/link";

import type { DemoAccountRowProps } from "@components/admin/interfaces/demoAccountTypes";

/**
 * See its activity (PFA-339), edit the recipient info and lifetime, and delete the account
 * (PFA-340) until it is over. On the phone card, also copy the link, the password and the whole
 * message (PFA-343); the desktop row shows them in full on its access line instead (PFA-344).
 */
const DemoAccountActions = ({
  account,
  name,
  onEdit,
  withCopyIcons = false,
  withActivity = true,
}: DemoAccountRowProps) => {
  const text = useTranslations("admin");
  const share = useDemoShare(account);
  const live = !isEnded(account);

  return (
    <div className="flex justify-end gap-1.5">
      {withCopyIcons && live && share.url && (
        <IconButton
          size={8}
          title={`${text.actions.copyLink} — ${name}`}
          onClick={share.copyLink}
        >
          <Copy />
        </IconButton>
      )}
      {withCopyIcons && live && share.password && (
        <>
          <IconButton
            size={8}
            variant="ghost"
            title={`${text.actions.copyPassword} — ${name}`}
            onClick={share.copyPassword}
          >
            <KeyRound />
          </IconButton>
          <IconButton
            size={8}
            variant="ghost"
            title={`${text.actions.copyMessage} — ${name}`}
            onClick={share.copyMessage}
          >
            <MessageSquareText />
          </IconButton>
        </>
      )}
      {withActivity && (
        <Link
          href={ADMIN_PATHS.activity(account.id)}
          title={`${text.actions.viewActivity} — ${name}`}
          aria-label={`${text.actions.viewActivity} — ${name}`}
          className={iconButtonVariants({ size: 8, variant: "ghost" })}
        >
          <Activity />
        </Link>
      )}
      <IconButton
        size={8}
        variant="ghost"
        title={`${text.actions.edit} — ${name}`}
        onClick={() => onEdit(account)}
      >
        <Pencil />
      </IconButton>
      {isEnded(account) ? (
        // Over: nothing left to delete, but on the desktop grid the slot stays so the columns line up (PFA-347).
        !withCopyIcons && (
          <span
            className="w-8"
            aria-hidden
          />
        )
      ) : (
        <DeleteDemoAccountButton
          account={account}
          name={name}
        />
      )}
    </div>
  );
};

export default DemoAccountActions;
