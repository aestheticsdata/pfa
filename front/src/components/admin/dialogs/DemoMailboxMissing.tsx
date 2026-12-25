import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { LoaderCircle, MailPlus } from "lucide-react";

interface DemoMailboxMissingProps {
  onRequest: () => void;
  isRequesting: boolean;
  hasFailed: boolean;
}

/** No mailbox yet (PFA-351): says so, and asks for it again. */
const DemoMailboxMissing = ({ onRequest, isRequesting, hasFailed }: DemoMailboxMissingProps) => {
  const text = useTranslations("admin");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-3">{text.mailbox.none}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isRequesting}
          aria-busy={isRequesting}
          onClick={onRequest}
        >
          {isRequesting ? <LoaderCircle className="animate-spin" /> : <MailPlus />}
          {isRequesting ? text.mailbox.requesting : text.mailbox.request}
        </Button>
      </div>
      {hasFailed && !isRequesting && (
        <p
          role="alert"
          className="text-xs text-neg"
        >
          {text.mailbox.failed}
        </p>
      )}
    </div>
  );
};

export default DemoMailboxMissing;
