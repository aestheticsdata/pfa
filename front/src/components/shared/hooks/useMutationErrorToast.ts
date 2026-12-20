"use client";

import useDemoQuotaToast from "@components/demo/hooks/useDemoQuotaToast";
import useTranslations from "@i18n/useTranslations";
import { isTransactionAborted } from "@lib/apiErrorCode";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

/** One id: a burst of rolled-back mutations shows one toast, not a stack of identical ones. */
const TRANSACTION_ABORTED_TOAST_ID = "transaction-aborted";

/**
 * One toast for every failed mutation that has no `onError` of its own (PFA-242). They used to
 * end in a `console.log`, so a failed save looked exactly like a successful one. Mutations with a
 * dedicated message keep their `onError` and are left alone here. Errors stay out of Iknos: the
 * API already logs the failed request.
 *
 * A rolled-back transaction (PFA-341) is the exception: whatever the mutation, it gets this one
 * message — nothing was changed, try again — and the dedicated `onError`s stand aside for it.
 *
 * A demo quota refusal (PFA-338) gets its own `exc` toast instead, never the red one, whether or
 * not the mutation has an `onError`.
 */
const useMutationErrorToast = () => {
  const queryClient = useQueryClient();
  const common = useTranslations("common");
  const message = common.mutationFailed;
  const abortedMessage = common.transactionAborted;
  const showDemoQuota = useDemoQuotaToast();

  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "error") return;
        if (isTransactionAborted(event.action.error)) {
          toast.error(abortedMessage, { id: TRANSACTION_ABORTED_TOAST_ID });
          return;
        }
        if (showDemoQuota(event.action.error)) return;
        if (event.mutation.options.onError) return;
        toast.error(message);
      }),
    [queryClient, message, abortedMessage, showDemoQuota],
  );
};

export default useMutationErrorToast;
