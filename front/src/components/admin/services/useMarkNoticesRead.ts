import useRequestHelper from "@helpers/useRequestHelper";
import { invalidateFamilies } from "@lib/query/invalidate";
import { QUERY_KEYS } from "@lib/query/keys";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { ApiError } from "@helpers/http";

/**
 * Marks some notices read — or all, with no IDs (PFA-339). The list, the badge and the unread dots
 * of the demo accounts follow (PFA-348).
 */
const useMarkNoticesRead = () => {
  const { privateRequest } = useRequestHelper();
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, string[] | null>({
    mutationFn: async (ids) => {
      await privateRequest("/admin/notifications/read", { method: "POST", data: ids ? { ids } : {} });
    },
    onSuccess: () =>
      invalidateFamilies(queryClient, [QUERY_KEYS.DEMO_NOTICES, QUERY_KEYS.DEMO_UNREAD, QUERY_KEYS.DEMO_ACCOUNTS]),
  });
};

export default useMarkNoticesRead;
