import { demoNoticesQuery } from "@components/admin/services/demoActivityQueries";
import useMarkNoticesRead from "@components/admin/services/useMarkNoticesRead";
import useRequestHelper from "@helpers/useRequestHelper";
import { useQuery } from "@tanstack/react-query";

/**
 * The admin's notices about the demo accounts (PFA-339): the list, and marking some — or all, with
 * no IDs — as read. The badge's count follows.
 */
const useDemoNotices = () => {
  const { privateRequest } = useRequestHelper();
  const list = useQuery(demoNoticesQuery(privateRequest));
  const markRead = useMarkNoticesRead();
  return { list, markRead };
};

export default useDemoNotices;
