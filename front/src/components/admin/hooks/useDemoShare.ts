import { formatHours } from "@components/admin/helpers/demoAccountDisplay";
import useCopyToClipboard from "@components/admin/hooks/useCopyToClipboard";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import useTranslations from "@i18n/useTranslations";
import { toast } from "sonner";

import type { DemoAccount, DemoCredentials } from "@src/schemas/demoAccounts";

/**
 * Copies a demo account's password, or the whole message to send (PFA-343), fetched on demand:
 * the credentials never sit in the query cache. A known password (one just issued) is used as is.
 */
const useDemoShare = (account: DemoAccount) => {
  const text = useTranslations("admin");
  const { fetchLink, fetchCredentials } = useDemoAccounts();
  const copy = useCopyToClipboard();

  const copyPassword = async (known?: DemoCredentials) => {
    try {
      const { password } = known ?? (await fetchCredentials(account.id));
      await copy(password, text.toasts.passwordCopied);
    } catch {
      toast.error(text.toasts.credentialsUnavailable);
    }
  };

  const copyMessage = async (known?: DemoCredentials) => {
    try {
      const [url, { login, password }] = await Promise.all([
        fetchLink(account.id),
        known ?? fetchCredentials(account.id),
      ]);
      const duration = formatHours(account.lifetimeHours, text.duration);
      await copy(text.result.message({ url, login, password, duration }), text.toasts.messageCopied);
    } catch {
      toast.error(text.toasts.credentialsUnavailable);
    }
  };

  return { copyPassword, copyMessage };
};

export default useDemoShare;
