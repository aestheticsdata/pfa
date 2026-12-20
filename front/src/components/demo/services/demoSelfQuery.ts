import { QUERY_KEYS } from "@lib/query/keys";
import { DemoSelfSchema } from "@src/schemas/demoAccounts";
import { parseResponse } from "@src/schemas/parseResponse";
import { queryOptions } from "@tanstack/react-query";

import type { PrivateRequest } from "@helpers/interfaces/httpTypes";

/** The demo account's own dates, for its banner (PFA-337). */
export const demoSelfQuery = (request: PrivateRequest) =>
  queryOptions({
    queryKey: [QUERY_KEYS.DEMO_SELF],
    queryFn: async () => {
      const response = await request("/demo/me");
      return parseResponse(DemoSelfSchema, response.data, "/demo/me");
    },
    retry: false,
  });
