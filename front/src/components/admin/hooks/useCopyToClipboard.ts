import useTranslations from "@i18n/useTranslations";
import { toast } from "sonner";

/** Copies a text and says so in a toast; a refused clipboard says how to do it by hand. */
const useCopyToClipboard = () => {
  const text = useTranslations("admin");

  return async (value: string, done: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(done, { duration: 2000 });
    } catch {
      toast.error(text.toasts.copyFailed);
    }
  };
};

export default useCopyToClipboard;
