"use client";

import { useAuth } from "@auth/context/AuthContext";
import { demoSelfQuery } from "@components/demo/services/demoSelfQuery";
import useRequestHelper from "@helpers/useRequestHelper";
import { invalidateFamilies } from "@lib/query/invalidate";
import { QUERY_KEYS } from "@lib/query/keys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type { DemoQuotas } from "@src/schemas/demoAccounts";

/**
 * The demo account's quotas (PFA-338), fresh after every successful save; null for any other
 * account, which never asks.
 */
const useDemoQuotas = (): DemoQuotas | null => {
  const { user } = useAuth();
  const isDemo = Boolean(user?.isDemo);
  const { privateRequest } = useRequestHelper();
  const queryClient = useQueryClient();
  const { data } = useQuery({ ...demoSelfQuery(privateRequest), enabled: isDemo, staleTime: 0 });

  useEffect(() => {
    if (!isDemo) return;
    return queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "success") {
        void invalidateFamilies(queryClient, [QUERY_KEYS.DEMO_SELF]);
      }
    });
  }, [queryClient, isDemo]);

  return isDemo ? (data?.quotas ?? null) : null;
};

export default useDemoQuotas;
