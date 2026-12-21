"use client";

import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import ConfirmDeleteDialog from "@components/shared/ConfirmDeleteDialog";
import { IconButton } from "@components/shared/IconButton";
import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import type { DemoAccountTarget } from "@components/admin/interfaces/demoAccountTypes";

interface DeleteDemoAccountButtonProps extends DemoAccountTarget {
  /** A red button with its words (the activity screen, PFA-347) rather than the list's bin icon. */
  labelled?: boolean;
  className?: string;
}

/**
 * "Delete this account" (PFA-340), behind a confirmation that names the receipts it erases
 * (PFA-347): the demo account and all its data, at any time, used or not.
 */
const DeleteDemoAccountButton = ({ account, name, labelled = false, className }: DeleteDemoAccountButtonProps) => {
  const text = useTranslations("admin");
  const { remove } = useDemoAccounts();
  const [open, setOpen] = useState(false);

  const confirm = () =>
    remove.mutate(account.id, {
      onSuccess: () => toast.success(text.toasts.deleted),
      onError: () => toast.error(text.toasts.deleteFailed),
    });

  return (
    <>
      {labelled ? (
        <Button
          type="button"
          variant="destructive"
          disabled={remove.isPending}
          onClick={() => setOpen(true)}
          className={className}
        >
          <Trash2 />
          {text.actions.delete}
        </Button>
      ) : (
        <IconButton
          size={8}
          variant="danger"
          title={`${text.actions.delete} — ${name}`}
          disabled={remove.isPending}
          onClick={() => setOpen(true)}
          className={className}
        >
          <Trash2 />
        </IconButton>
      )}
      <ConfirmDeleteDialog
        open={open}
        onOpenChange={setOpen}
        title={text.deletion.title(name)}
        description={text.deletion.body(account.quotas?.images.used ?? 0)}
        confirmLabel={text.deletion.confirm}
        onConfirm={confirm}
      />
    </>
  );
};

export default DeleteDemoAccountButton;
