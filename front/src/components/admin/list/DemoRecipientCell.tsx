import useTranslations from "@i18n/useTranslations";
import { ExternalLink } from "lucide-react";

import type { DemoAccount } from "@src/schemas/demoAccounts";

interface DemoRecipientCellProps {
  account: DemoAccount;
  name: string;
}

/**
 * The row's name, and under it the recipient (when the name is the label), the LinkedIn link, and
 * the account's login while it can be used (PFA-343).
 */
const DemoRecipientCell = ({ account, name }: DemoRecipientCellProps) => {
  const text = useTranslations("admin");
  const recipient = account.label ? account.recipientName : null;

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-sm text-ink">{name}</span>
      {(recipient || account.linkedinUrl) && (
        <span className="flex items-center gap-2 text-xs text-ink-4">
          {recipient && <span className="truncate">{recipient}</span>}
          {account.linkedinUrl && (
            <a
              href={account.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-ink-3 transition-colors hover:text-ink"
            >
              {text.list.linkedin}
              <ExternalLink className="size-3" />
            </a>
          )}
        </span>
      )}
      {account.login && <span className="num truncate text-2xs text-ink-4">{account.login}</span>}
    </div>
  );
};

export default DemoRecipientCell;
