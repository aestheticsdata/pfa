import { demoNoticesQuery } from "@components/admin/services/demoActivityQueries";
import useRequestHelper from "@helpers/useRequestHelper";
import { invalidateFamilies } from "@lib/query/invalidate";
import { QUERY_KEYS } from "@lib/query/keys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { ApiError } from "@helpers/http";

/**
 * The admin's notices about the demo accounts (PFA-339): the list, and marking some — or all, with
 * no IDs — as read. The badge's count follows.
 */
const useDemoNotices = () => {
  const { privateRequest } = useRequestHelper();
  const queryClient = useQueryClient();

  const list = useQuery(demoNoticesQuery(privateRequest));

  const markRead = useMutation<void, ApiError, string[] | null>({
    mutationFn: async (ids) => {
      await privateRequest("/admin/notifications/read", { method: "POST", data: ids ? { ids } : {} });
    },
    onSuccess: () => invalidateFamilies(queryClient, [QUERY_KEYS.DEMO_NOTICES, QUERY_KEYS.DEMO_UNREAD]),
  });

  return { list, markRead };
};

export default useDemoNotices;
