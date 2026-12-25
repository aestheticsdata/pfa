import CopyField from "@components/admin/dialogs/CopyField";
import DemoMailboxMissing from "@components/admin/dialogs/DemoMailboxMissing";
import useTranslations from "@i18n/useTranslations";

import type { DemoMailboxProps } from "@components/admin/interfaces/demoAccountTypes";

interface DemoMailboxFieldsProps extends DemoMailboxProps {
  /** Starts the fields' ids. */
  id: string;
}

/** The account's mailbox in a dialog (PFA-351): its link, address and password, or the button to ask for it. */
const DemoMailboxFields = ({ id, demoMailbox }: DemoMailboxFieldsProps) => {
  const text = useTranslations("admin");
  const { mailbox, offered, request, isRequesting, hasFailed } = demoMailbox;
  if (!offered) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 text-2xs uppercase tracking-caps text-ink-4">
        <span className="h-px flex-1 bg-line-soft" />
        {text.mailbox.title}
        <span className="h-px flex-1 bg-line-soft" />
      </div>
      {mailbox ? (
        <>
          <CopyField
            id={`${id}-link`}
            label={text.mailbox.link}
            value={mailbox.url}
            copied={text.toasts.linkCopied}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <CopyField
              id={`${id}-address`}
              label={text.mailbox.address}
              value={mailbox.address}
              copied={text.toasts.addressCopied}
            />
            <CopyField
              id={`${id}-password`}
              label={text.mailbox.password}
              value={mailbox.password}
              copied={text.toasts.passwordCopied}
            />
          </div>
        </>
      ) : (
        <DemoMailboxMissing
          onRequest={request}
          isRequesting={isRequesting}
          hasFailed={hasFailed}
        />
      )}
    </div>
  );
};

export default DemoMailboxFields;
