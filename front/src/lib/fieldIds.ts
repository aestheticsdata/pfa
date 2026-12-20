/**
 * Ids a form field's label and error message carry, so the control can point
 * `aria-labelledby` / `aria-describedby` at them (PFA-325). One place derives
 * them from the control's id, so `FieldShell` and the field never drift apart.
 */
export const fieldLabelId = (controlId: string) => `${controlId}-label`;

export const fieldErrorId = (controlId: string) => `${controlId}-error`;

/** `aria-describedby` for a control: its error's id while one shows, else nothing. */
export const describedByError = (controlId: string, error: string | undefined) =>
  error ? fieldErrorId(controlId) : undefined;
