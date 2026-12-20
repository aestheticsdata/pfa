"use client";

import { demoQuotaMessage } from "@components/demo/helpers/demoQuotaMessage";
import useTranslations from "@i18n/useTranslations";
import { invalidateFamilies } from "@lib/query/invalidate";
import { QUERY_KEYS } from "@lib/query/keys";
import { useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { toast } from "sonner";

/**
 * Shows a demo quota refusal (PFA-338) as a non-blocking `exc` toast, never a red one, and
 * refreshes the quota card. Answers false for any other error, which keeps its own message.
 */
const useDemoQuotaToast = () => {
  const { quota } = useTranslations("demo");
  const queryClient = useQueryClient();

  return (error: unknown): boolean => {
    const message = demoQuotaMessage(error, quota);
    if (!message) return false;
    toast(message.title, {
      description: message.description,
      icon: <Info className="size-4 text-exc" />,
      closeButton: true,
    });
    void invalidateFamilies(queryClient, [QUERY_KEYS.DEMO_SELF]);
    return true;
  };
};

export default useDemoQuotaToast;
