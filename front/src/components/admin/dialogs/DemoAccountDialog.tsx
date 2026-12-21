"use client";

import DemoAccountFormFields from "@components/admin/dialogs/DemoAccountFormFields";
import DemoCredentialsSection from "@components/admin/dialogs/DemoCredentialsSection";
import DemoLinkResult from "@components/admin/dialogs/DemoLinkResult";
import DemoQuotaReminder from "@components/admin/dialogs/DemoQuotaReminder";
import { demoDisplayName, toDemoFields, toFormValues } from "@components/admin/helpers/demoAccountDisplay";
import { makeDemoAccountSchema } from "@components/admin/schema";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { Button } from "@components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog";
import { displayPopup } from "@helpers/displayPopup";
import { zodResolver } from "@hookform/resolvers/zod";
import useTranslations from "@i18n/useTranslations";
import { Info } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import type { DemoAccountForm } from "@components/admin/schema";
import type { ApiError } from "@helpers/http";
import type { DemoAccount, GeneratedDemoAccount } from "@src/schemas/demoAccounts";

interface DemoAccountDialogProps {
  /** The account to edit; null generates a new one. */
  account: DemoAccount | null;
  onClose: () => void;
}

const LIMIT_REACHED = "DEMO_LIMIT_REACHED";

/** The limit's own message when the API refused for it (409 DEMO_LIMIT_REACHED), else the generic one. */
const limitOf = (error: ApiError | null): number | null => {
  const data = error?.response.data as { code?: string; max?: number } | undefined;
  return data?.code === LIMIT_REACHED && typeof data.max === "number" ? data.max : null;
};

/**
 * Generate a demo link (PFA-337, screens 02–03) or edit an existing account: the same optional
 * recipient fields and lifetime. A generation ends on the link, the login and the password.
 */
const DemoAccountDialog = ({ account, onClose }: DemoAccountDialogProps) => {
  const text = useTranslations("admin");
  const { generate, update } = useDemoAccounts();
  const [generated, setGenerated] = useState<GeneratedDemoAccount | null>(null);
  const [open, setOpen] = useState(true);
  const isEditing = account !== null;
  const mutation = isEditing ? update : generate;

  const close = () => {
    setOpen(false);
    setTimeout(onClose, 200);
  };

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<DemoAccountForm>({
    resolver: zodResolver(makeDemoAccountSchema(text.form.errors)),
    mode: "onTouched",
    defaultValues: toFormValues(account),
  });

  const onSubmit = (values: DemoAccountForm) => {
    const fields = toDemoFields(values);
    if (isEditing) {
      update.mutate(
        { id: account.id, fields },
        {
          onSuccess: () => {
            displayPopup({ text: text.toasts.saved });
            close();
          },
        },
      );
      return;
    }
    generate.mutate(fields, { onSuccess: setGenerated });
  };

  const limit = limitOf(mutation.error);
  const failure = mutation.error
    ? limit !== null
      ? text.form.errors.limit(limit)
      : isEditing
        ? text.form.errors.saveFailed
        : text.form.errors.generic
    : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => !isOpen && close()}
    >
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto border-line bg-surface-elev p-0 sm:max-w-140">
        <DialogHeader className="flex-row items-center justify-between space-y-0 border-b border-line-soft px-5.5 py-4.5 text-left">
          <DialogTitle className="pr-8 text-base font-semibold tracking-snug text-ink">
            {isEditing ? text.form.editTitle : text.form.generateTitle}
          </DialogTitle>
          <DialogDescription className="sr-only">{text.form.private}</DialogDescription>
        </DialogHeader>

        {generated ? (
          <DemoLinkResult
            generated={generated}
            name={demoDisplayName(generated.account, text.list.fallbackName)}
            onDone={close}
          />
        ) : (
          <>
            {isEditing && account.login && <DemoCredentialsSection account={account} />}
            <form
              noValidate
              onSubmit={handleSubmit(onSubmit)}
            >
              <div className="flex flex-col gap-4.5 px-5.5 py-5.5">
                <DemoAccountFormFields
                  register={register}
                  control={control}
                  errors={errors}
                />
                {!isEditing && (
                  <>
                    <p className="flex items-start gap-2.5 rounded-md bg-surface-hi px-3.5 py-3 text-xs text-ink-3">
                      <Info className="mt-px size-3.5 shrink-0 text-exc" />
                      {text.form.info}
                    </p>
                    <DemoQuotaReminder />
                  </>
                )}
                {failure && (
                  <p
                    role="alert"
                    className="rounded-md border border-danger-border-soft bg-danger-surface px-3.5 py-3 text-xs text-neg"
                  >
                    {failure}
                  </p>
                )}
              </div>
              <DialogFooter className="border-t border-line-soft px-5.5 py-4">
                <Button
                  type="button"
                  variant="muted"
                  onClick={close}
                >
                  {text.actions.cancel}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={mutation.isPending}
                >
                  {isEditing ? text.actions.save : text.form.submit}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default DemoAccountDialog;
