import { TextInput } from "@components/shared/TextInput";
import { Label } from "@components/ui/label";
import { describedByError, fieldErrorId } from "@lib/fieldIds";

import type { SpendingForm } from "@components/spendings/common/spendingModal/schema";
import type { LabelSuggestion } from "@src/schemas/spendings";
import type { Dispatch, SetStateAction } from "react";
import type { UseFormClearErrors, UseFormRegister } from "react-hook-form";

interface LabelFieldProps {
  register: UseFormRegister<SpendingForm>;
  /**
   * The error message, not RHF's `errors` object: RHF mutates that object in
   * place, so its reference never changes and the memoized field would skip the
   * re-render that shows/hides the error (COS-164).
   */
  error: string | undefined;
  clearErrors: UseFormClearErrors<SpendingForm>;
  /** Recurrings and groups (PFA-189) show no past-label chips. */
  hideSuggestions: boolean;
  /** Group mode names the field after the store instead (PFA-189). */
  label: string;
  placeholder: string;
  labelSuggestions: LabelSuggestion[];
  applySuggestion: (suggestion: LabelSuggestion) => void;
  setLabelQuery: Dispatch<SetStateAction<string>>;
}

// Shared by the real chips and the invisible placeholder, so an empty row keeps
// the exact same height as a filled one (COS-159).
const CHIP_CLASSNAME =
  "min-w-0 shrink truncate rounded-md border border-line bg-surface-hi px-2 py-1 text-2xs text-ink-2";

const LabelField = ({
  register,
  error,
  clearErrors,
  hideSuggestions,
  label,
  placeholder,
  labelSuggestions,
  applySuggestion,
  setLabelQuery,
}: LabelFieldProps) => {
  const suggestions = hideSuggestions ? [] : labelSuggestions;

  return (
    <div className="flex flex-col gap-2">
      {/*
        The error rides on the field's label line — a line that always exists and
        is taller than the message, so showing it costs no extra height (COS-164).
      */}
      <div className="flex items-baseline justify-between gap-2">
        <Label
          htmlFor="spendingLabel"
          className="text-sm text-ink-2"
        >
          {label}
        </Label>
        {error && (
          <p
            id={fieldErrorId("spendingLabel")}
            className="min-w-0 truncate text-xs text-neg"
          >
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <TextInput
          id="spendingLabel"
          data-testid="spending-label"
          placeholder={placeholder}
          className="dark:bg-surface-base"
          aria-invalid={!!error}
          aria-describedby={describedByError("spendingLabel", error)}
          {...register("spendingLabel", {
            onChange: (e) => {
              const value = e.target.value;
              setLabelQuery(value);
              // The zod resolver is async, so waiting for it to clear the error
              // leaves the message on screen for a keystroke. Any non-empty
              // value already satisfies the only rule on this field, so drop it
              // synchronously here (COS-164).
              if (value) clearErrors("spendingLabel");
            },
          })}
        />
        {/*
          Suggestion row: always mounted and always one line high (no wrap, chips
          truncate), so the dialog keeps a constant height while typing — the list
          shrinks and grows on every keystroke (COS-159).
        */}
        <div className="flex gap-1.5">
          {suggestions.length > 0 ? (
            suggestions.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => applySuggestion(s)}
                className={`${CHIP_CLASSNAME} cursor-pointer transition-colors hover:border-ink-4 hover:text-ink`}
              >
                {s.label}
                {s.category && <span className="text-ink-4"> — {s.category}</span>}
              </button>
            ))
          ) : (
            <span
              aria-hidden
              className={`${CHIP_CLASSNAME} invisible`}
            >
              &nbsp;
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default LabelField;
