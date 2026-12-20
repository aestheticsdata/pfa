"use client";

import { demoUnreadQuery } from "@components/admin/services/demoActivityQueries";
import useRequestHelper from "@helpers/useRequestHelper";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { useQuery } from "@tanstack/react-query";

/**
 * The unread count on the Admin link (PFA-339), on every page: mounted with that link only, which
 * only the admin has. The exc look flags something to review — a quota hit, a refused sign-in, an
 * image — never red, which stays for deletion.
 */
const AdminNavBadge = () => {
  const { privateRequest } = useRequestHelper();
  const text = useTranslations("adminActivity");
  const { data } = useQuery(demoUnreadQuery(privateRequest));
  if (!data?.count) return null;

  const label = data.warning ? `${text.nav.unread(data.count)}, ${text.nav.warning}` : text.nav.unread(data.count);
  return (
    <span
      data-testid="admin-unread"
      data-warning={data.warning}
      className={cn(
        "num ml-1.5 inline-grid min-w-4.5 place-items-center rounded-full px-1.5 text-xs leading-4.5",
        data.warning ? "bg-exc-bg text-exc" : "bg-accent-bg text-accent-strong",
      )}
    >
      <span aria-hidden>{data.count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
};

export default AdminNavBadge;
