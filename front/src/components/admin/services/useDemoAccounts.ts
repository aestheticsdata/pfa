import { demoLinkUrl } from "@components/admin/helpers/demoAccountDisplay";
import { demoAccountsQuery } from "@components/admin/services/demoAccountQueries";
import useRequestHelper from "@helpers/useRequestHelper";
import { invalidateFamilies } from "@lib/query/invalidate";
import { QUERY_KEYS } from "@lib/query/keys";
import {
  DemoAccountSchema,
  DemoCredentialsSchema,
  DemoLinkSchema,
  GeneratedDemoAccountSchema,
} from "@src/schemas/demoAccounts";
import { parseResponse } from "@src/schemas/parseResponse";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { DemoAccountFields } from "@components/admin/interfaces/demoAccountTypes";
import type { ApiError } from "@helpers/http";
import type { DemoAccount, DemoCredentials, GeneratedDemoAccount } from "@src/schemas/demoAccounts";

/** What an edit sends: the account and its new fields. */
interface DemoAccountEdit {
  id: string;
  fields: DemoAccountFields;
}

/**
 * The admin's demo accounts (PFA-337): the list, generating one, editing one, deleting one
 * (PFA-340), and the same link again. Failures are shown in the dialog that asked, never as the app-wide toast.
 */
const useDemoAccounts = () => {
  const { privateRequest } = useRequestHelper();
  const queryClient = useQueryClient();
  const invalidate = () => invalidateFamilies(queryClient, [QUERY_KEYS.DEMO_ACCOUNTS]);

  const list = useQuery(demoAccountsQuery(privateRequest));

  const generate = useMutation<GeneratedDemoAccount, ApiError, DemoAccountFields>({
    mutationFn: async (fields) => {
      const response = await privateRequest("/admin/demo-accounts", { method: "POST", data: fields });
      return parseResponse(GeneratedDemoAccountSchema, response.data, "/admin/demo-accounts");
    },
    onSuccess: invalidate,
    onError: () => {},
  });

  const update = useMutation<DemoAccount, ApiError, DemoAccountEdit>({
    mutationFn: async ({ id, fields }) => {
      const response = await privateRequest(`/admin/demo-accounts/${id}`, { method: "PATCH", data: fields });
      return parseResponse(DemoAccountSchema, response.data, "/admin/demo-accounts/:id");
    },
    onSuccess: invalidate,
    onError: () => {},
  });

  /** The account and all its data (PFA-340); the row stays in the list as deleted. */
  const remove = useMutation<DemoAccount, ApiError, string>({
    mutationFn: async (id) => {
      const response = await privateRequest(`/admin/demo-accounts/${id}`, { method: "DELETE" });
      return parseResponse(DemoAccountSchema, response.data, "/admin/demo-accounts/:id");
    },
    onSuccess: invalidate,
    onError: () => {},
  });

  const fetchLink = async (id: string): Promise<string> => {
    const response = await privateRequest(`/admin/demo-accounts/${id}/link`);
    return demoLinkUrl(parseResponse(DemoLinkSchema, response.data, "/admin/demo-accounts/:id/link").path);
  };

  /** The login and password again (PFA-343): fetched on demand, never kept in the query cache. */
  const fetchCredentials = async (id: string): Promise<DemoCredentials> => {
    const response = await privateRequest(`/admin/demo-accounts/${id}/credentials`);
    return parseResponse(DemoCredentialsSchema, response.data, "/admin/demo-accounts/:id/credentials");
  };

  /** A new password (PFA-343), for an account made before passwords could be copied again. */
  const renewPassword = useMutation<DemoCredentials, ApiError, string>({
    mutationFn: async (id) => {
      const response = await privateRequest(`/admin/demo-accounts/${id}/password`, { method: "POST" });
      return parseResponse(DemoCredentialsSchema, response.data, "/admin/demo-accounts/:id/password");
    },
    onSuccess: invalidate,
    onError: () => {},
  });

  return { list, generate, update, remove, fetchLink, fetchCredentials, renewPassword };
};

export default useDemoAccounts;
