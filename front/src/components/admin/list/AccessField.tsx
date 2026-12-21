import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { Copy } from "lucide-react";

interface AccessFieldProps {
  id: string;
  label: string;
  value: string;
  onCopy: () => void;
}

/** One value of a row's access line (PFA-344): its label, the value in full, and a labelled copy button. */
const AccessField = ({ id, label, value, onCopy }: AccessFieldProps) => {
  const text = useTranslations("admin");

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-2xs font-medium uppercase tracking-caps text-ink-3"
      >
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(event) => event.target.select()}
          className="num h-9 min-w-0 flex-1 truncate rounded-lg border border-line bg-surface-base px-3 text-xs text-ink"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onCopy}
        >
          <Copy />
          {text.actions.copy}
        </Button>
      </div>
    </div>
  );
};

export default AccessField;
