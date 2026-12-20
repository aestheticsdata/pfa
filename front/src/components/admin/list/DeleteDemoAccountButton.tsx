"use client";

import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import ConfirmDeleteDialog from "@components/shared/ConfirmDeleteDialog";
import { IconButton } from "@components/shared/IconButton";
import useTranslations from "@i18n/useTranslations";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import type { DemoAccountTarget } from "@components/admin/interfaces/demoAccountTypes";

/**
 * "Delete this account" (PFA-340), behind a confirmation: the demo account and all its data, at any
 * time, used or not. On the list, and meant for the account's activity screen too.
 */
const DeleteDemoAccountButton = ({ account, name }: DemoAccountTarget) => {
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
      <IconButton
        size={8}
        variant="danger"
        title={`${text.actions.delete} — ${name}`}
        disabled={remove.isPending}
        onClick={() => setOpen(true)}
      >
        <Trash2 />
      </IconButton>
      <ConfirmDeleteDialog
        open={open}
        onOpenChange={setOpen}
        title={text.deletion.title(name)}
        description={text.deletion.body}
        confirmLabel={text.deletion.confirm}
        onConfirm={confirm}
      />
    </>
  );
};

export default DeleteDemoAccountButton;
