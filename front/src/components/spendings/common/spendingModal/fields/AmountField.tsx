import { FieldShell } from "@components/shared/FieldShell";
import useTranslations from "@i18n/useTranslations";
import { describedByError } from "@lib/fieldIds";

import type { SpendingForm } from "@components/spendings/common/spendingModal/schema";
import type { UseFormRegister } from "react-hook-form";

interface AmountFieldProps {
  register: UseFormRegister<SpendingForm>;
  /** Message string, not RHF's in-place-mutated `errors` object — see LabelField (COS-164). */
  error: string | undefined;
}

const AmountField = ({ register, error }: AmountFieldProps) => {
  const spendings = useTranslations("spendings");

  return (
    <FieldShell
      label={spendings.modal.fields.amount}
      htmlFor="spendingAmount"
      error={error}
    >
      <div className="flex items-baseline gap-2 rounded-md border border-line bg-surface-base px-3 py-2.5 transition-colors focus-within:border-accent-d">
        <input
          id="spendingAmount"
          data-testid="spending-amount"
          inputMode="decimal"
          placeholder="0,00"
          aria-invalid={!!error}
          aria-describedby={describedByError("spendingAmount", error)}
          className="num min-w-0 flex-1 bg-transparent text-sm font-medium tracking-tight text-ink outline-none placeholder:text-ink-5"
          {...register("spendingAmount")}
        />
        <span
          aria-hidden
          className="num text-sm text-ink-3"
        >
          €
        </span>
      </div>
    </FieldShell>
  );
};

export default AmountField;
