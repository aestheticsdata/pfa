import { DEMO_ACCOUNTS_POLL_MS } from "@components/admin/config/demoActivity";
import { QUERY_KEYS } from "@lib/query/keys";
import { DemoAccountListSchema } from "@src/schemas/demoAccounts";
import { parseResponse } from "@src/schemas/parseResponse";
import { queryOptions } from "@tanstack/react-query";

import type { PrivateRequest } from "@helpers/interfaces/httpTypes";

/** The admin's demo accounts (PFA-337), newest first. Polled while the page is in front, and
 * fetched again on return to the tab, despite the app's long staleTime (PFA-345). */
export const demoAccountsQuery = (request: PrivateRequest) =>
  queryOptions({
    queryKey: [QUERY_KEYS.DEMO_ACCOUNTS],
    queryFn: async () => {
      const response = await request("/admin/demo-accounts");
      return parseResponse(DemoAccountListSchema, response.data, "/admin/demo-accounts");
    },
    refetchInterval: DEMO_ACCOUNTS_POLL_MS,
    refetchOnWindowFocus: "always",
    retry: false,
  });
