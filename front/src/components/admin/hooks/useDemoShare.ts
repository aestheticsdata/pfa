import { demoLinkUrl, formatHours } from "@components/admin/helpers/demoAccountDisplay";
import useCopyToClipboard from "@components/admin/hooks/useCopyToClipboard";
import useTranslations from "@i18n/useTranslations";
import { toast } from "sonner";

import type { DemoShareUpdate } from "@components/admin/interfaces/demoAccountTypes";
import type { DemoAccount } from "@src/schemas/demoAccounts";

/**
 * A live demo account's link, login and password as the admin list gives them (PFA-344), and the
 * copies of each and of the whole message to send, its mailbox included when it has one (PFA-351).
 * A password just issued, or a mailbox just obtained, replaces the listed one.
 */
const useDemoShare = (account: DemoAccount, issued: DemoShareUpdate = {}) => {
  const text = useTranslations("admin");
  const copy = useCopyToClipboard();
  const url = account.linkPath ? demoLinkUrl(account.linkPath) : null;
  const login = account.login ?? null;
  const password = issued.password ?? account.password ?? null;
  const mailbox = issued.mailbox ?? account.mailbox ?? null;

  const copyValue = (value: string | null, done: string) =>
    value ? copy(value, done) : toast.error(text.toasts.credentialsUnavailable);

  const copyMessage = () => {
    if (!url || !login || !password) {
      toast.error(text.toasts.credentialsUnavailable);
      return;
    }
    const duration = formatHours(account.lifetimeHours, text.duration);
    copy(text.result.message({ url, login, password, duration, mailbox }), text.toasts.messageCopied);
  };

  return {
    url,
    login,
    password,
    copyLink: () => copyValue(url, text.toasts.linkCopied),
    copyLogin: () => copyValue(login, text.toasts.loginCopied),
    copyPassword: () => copyValue(password, text.toasts.passwordCopied),
    copyMessage,
  };
};

export default useDemoShare;
