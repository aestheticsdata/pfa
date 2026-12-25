import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { useState } from "react";

import type { DemoMailboxControl, DemoMailboxTarget } from "@components/admin/interfaces/demoAccountTypes";
import type { DemoMailbox } from "@src/schemas/demoAccounts";

/**
 * A demo account's Postwell mailbox (PFA-351) and the request for one when it has none. A mailbox
 * just obtained replaces the one the screen was opened with.
 */
const useDemoMailbox = ({ accountId, mailbox }: DemoMailboxTarget): DemoMailboxControl => {
  const { requestMailbox } = useDemoAccounts();
  const [obtained, setObtained] = useState<DemoMailbox | null>(null);

  return {
    offered: mailbox !== undefined,
    mailbox: mailbox ?? obtained,
    request: () => requestMailbox.mutate(accountId, { onSuccess: setObtained }),
    isRequesting: requestMailbox.isPending,
    hasFailed: requestMailbox.isError,
  };
};

export default useDemoMailbox;
