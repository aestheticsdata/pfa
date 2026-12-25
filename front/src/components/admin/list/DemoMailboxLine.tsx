import DemoMailboxMissing from "@components/admin/dialogs/DemoMailboxMissing";
import useCopyToClipboard from "@components/admin/hooks/useCopyToClipboard";
import AccessField from "@components/admin/list/AccessField";
import useTranslations from "@i18n/useTranslations";

import type { DemoMailboxProps } from "@components/admin/interfaces/demoAccountTypes";

interface DemoMailboxLineProps extends DemoMailboxProps {
  accountId: string;
}

/** The account's mailbox under its access on desktop (PFA-351): its link, address and password in full. */
const DemoMailboxLine = ({ accountId, demoMailbox }: DemoMailboxLineProps) => {
  const text = useTranslations("admin");
  const copy = useCopyToClipboard();
  const { mailbox, offered, request, isRequesting, hasFailed } = demoMailbox;
  if (!offered) return null;

  if (!mailbox) {
    return (
      <div className="border-t border-line-soft bg-tile-panel px-4.5 py-3.5">
        <DemoMailboxMissing
          onRequest={request}
          isRequesting={isRequesting}
          hasFailed={hasFailed}
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1.2fr)_minmax(0,1fr)] items-end gap-4 border-t border-line-soft bg-tile-panel px-4.5 pt-3.5 pb-4">
      <AccessField
        id={`demo-mailbox-link-${accountId}`}
        label={text.mailbox.link}
        value={mailbox.url}
        onCopy={() => copy(mailbox.url, text.toasts.linkCopied)}
      />
      <AccessField
        id={`demo-mailbox-address-${accountId}`}
        label={text.mailbox.address}
        value={mailbox.address}
        onCopy={() => copy(mailbox.address, text.toasts.addressCopied)}
      />
      <AccessField
        id={`demo-mailbox-password-${accountId}`}
        label={text.mailbox.password}
        value={mailbox.password}
        onCopy={() => copy(mailbox.password, text.toasts.passwordCopied)}
      />
    </div>
  );
};

export default DemoMailboxLine;
