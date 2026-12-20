"use client";

import useCopyToClipboard from "@components/admin/hooks/useCopyToClipboard";
import { IconButton } from "@components/shared/IconButton";
import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { Copy } from "lucide-react";

interface CopyFieldProps {
  id: string;
  label: string;
  value: string;
  /** Toast once copied. */
  copied: string;
  /** The link: a labelled primary button rather than an icon. */
  prominent?: boolean;
}

/** A read-only value in mono with its copy button (PFA-337): the link, the login, the password. */
const CopyField = ({ id, label, value, copied, prominent = false }: CopyFieldProps) => {
  const text = useTranslations("admin");
  const copy = useCopyToClipboard();

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label
        htmlFor={id}
        className="text-sm text-ink-2"
      >
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(event) => event.target.select()}
          className={cn(
            "num h-10 min-w-0 flex-1 truncate rounded-md border bg-surface-base px-3 text-sm text-ink",
            prominent ? "border-accent-d" : "border-line",
          )}
        />
        {prominent ? (
          <Button
            variant="primary"
            onClick={() => copy(value, copied)}
          >
            <Copy />
            {text.actions.copy}
          </Button>
        ) : (
          <IconButton
            size={9}
            title={`${text.actions.copy} — ${label}`}
            onClick={() => copy(value, copied)}
          >
            <Copy />
          </IconButton>
        )}
      </div>
    </div>
  );
};

export default CopyField;
