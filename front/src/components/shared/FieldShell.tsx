import { Label } from "@components/ui/label";
import { fieldErrorId, fieldLabelId } from "@lib/fieldIds";
import { cn } from "@lib/utils";

import type { ReactNode } from "react";

interface FieldShellProps {
  label: ReactNode;
  htmlFor?: string;
  /**
   * Id for the label when the control is not a labelable input (a combobox
   * button): the control names itself with `aria-labelledby` instead, so a click
   * on the label does not fire the button.
   */
  labelId?: string;
  /** Error message rendered below the control (falsy = hidden). */
  error?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Vertical form-field wrapper: label + control slot + optional error message.
 *
 * With `htmlFor`, the label gets the id `<htmlFor>-label` and the error the id
 * `<htmlFor>-error` (see `fieldErrorId`), so the control can point
 * `aria-labelledby` / `aria-describedby` at them (PFA-325).
 */
function FieldShell({ label, htmlFor, labelId, error, className, children }: FieldShellProps) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label
        id={labelId ?? (htmlFor && fieldLabelId(htmlFor))}
        htmlFor={htmlFor}
        className="text-sm text-ink-2"
      >
        {label}
      </Label>
      {children}
      {error && (
        <p
          id={htmlFor && fieldErrorId(htmlFor)}
          className="text-xs text-neg"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export { FieldShell };
