"use client";

import LifetimeField from "@components/admin/dialogs/LifetimeField";
import { FieldShell } from "@components/shared/FieldShell";
import { TextInput } from "@components/shared/TextInput";
import useTranslations from "@i18n/useTranslations";
import { describedByError, fieldLabelId } from "@lib/fieldIds";
import { cn } from "@lib/utils";
import { Controller } from "react-hook-form";

import type { DemoAccountForm } from "@components/admin/schema";
import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";

interface DemoAccountFormFieldsProps {
  register: UseFormRegister<DemoAccountForm>;
  control: Control<DemoAccountForm>;
  errors: FieldErrors<DemoAccountForm>;
}

const TEXTAREA =
  "min-h-20 w-full resize-y rounded-md border border-line bg-surface-base px-3 py-2 text-sm text-ink placeholder:text-ink-5 focus-visible:border-accent-d focus-visible:outline-none";

const ID = {
  label: "demo-label",
  recipientName: "demo-recipient",
  linkedinUrl: "demo-linkedin",
  contactEmail: "demo-email",
  notes: "demo-notes",
  lifetime: "demo-lifetime",
} as const;

/** The recipient fields (all optional, no required marker) and the lifetime, shared by generate and edit. */
const DemoAccountFormFields = ({ register, control, errors }: DemoAccountFormFieldsProps) => {
  const { form } = useTranslations("admin");

  return (
    <>
      <p className="text-xs text-ink-3">{form.private}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <FieldShell
          label={form.label}
          htmlFor={ID.label}
          error={errors.label?.message}
        >
          <TextInput
            id={ID.label}
            placeholder={form.labelPlaceholder}
            autoComplete="off"
            aria-describedby={describedByError(ID.label, errors.label?.message)}
            {...register("label")}
          />
        </FieldShell>
        <FieldShell
          label={form.recipientName}
          htmlFor={ID.recipientName}
          error={errors.recipientName?.message}
        >
          <TextInput
            id={ID.recipientName}
            placeholder={form.recipientNamePlaceholder}
            autoComplete="off"
            aria-describedby={describedByError(ID.recipientName, errors.recipientName?.message)}
            {...register("recipientName")}
          />
        </FieldShell>
        <FieldShell
          label={form.linkedinUrl}
          htmlFor={ID.linkedinUrl}
          error={errors.linkedinUrl?.message}
        >
          <TextInput
            id={ID.linkedinUrl}
            type="url"
            inputMode="url"
            placeholder={form.linkedinUrlPlaceholder}
            autoComplete="off"
            aria-describedby={describedByError(ID.linkedinUrl, errors.linkedinUrl?.message)}
            {...register("linkedinUrl")}
          />
        </FieldShell>
        <FieldShell
          label={form.contactEmail}
          htmlFor={ID.contactEmail}
          error={errors.contactEmail?.message}
        >
          <TextInput
            id={ID.contactEmail}
            type="email"
            placeholder={form.contactEmailPlaceholder}
            autoComplete="off"
            aria-describedby={describedByError(ID.contactEmail, errors.contactEmail?.message)}
            {...register("contactEmail")}
          />
        </FieldShell>
      </div>
      <FieldShell
        label={form.notes}
        htmlFor={ID.notes}
        error={errors.notes?.message}
      >
        <textarea
          id={ID.notes}
          placeholder={form.notesPlaceholder}
          aria-describedby={describedByError(ID.notes, errors.notes?.message)}
          className={cn(TEXTAREA, "overflow-y-auto")}
          {...register("notes")}
        />
      </FieldShell>
      <div className="flex flex-col gap-2">
        <span
          id={fieldLabelId(ID.lifetime)}
          className="text-sm text-ink-2"
        >
          {form.lifetime}
        </span>
        <Controller
          control={control}
          name="lifetimeHours"
          render={({ field }) => (
            <LifetimeField
              id={ID.lifetime}
              hours={field.value}
              onChange={field.onChange}
              error={errors.lifetimeHours?.message}
            />
          )}
        />
      </div>
    </>
  );
};

export default DemoAccountFormFields;
