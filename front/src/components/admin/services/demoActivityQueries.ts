import { UNREAD_POLL_MS } from "@components/admin/config/demoActivity";
import { QUERY_KEYS } from "@lib/query/keys";
import {
  DemoActivitySchema,
  DemoImageDataSchema,
  DemoNoticeListSchema,
  DemoUnreadSchema,
} from "@src/schemas/demoActivity";
import { parseResponse } from "@src/schemas/parseResponse";
import { queryOptions } from "@tanstack/react-query";

import type { DemoImageRef } from "@components/admin/interfaces/demoActivityTypes";
import type { PrivateRequest } from "@helpers/interfaces/httpTypes";

/** The admin badge (PFA-339): unread notices, polled from every page while the admin is signed in. */
export const demoUnreadQuery = (request: PrivateRequest) =>
  queryOptions({
    queryKey: [QUERY_KEYS.DEMO_UNREAD],
    queryFn: async () => {
      const response = await request("/admin/notifications/unread");
      return parseResponse(DemoUnreadSchema, response.data, "/admin/notifications/unread");
    },
    refetchInterval: UNREAD_POLL_MS,
    retry: false,
  });

/** The newest notices, newest burst first. */
export const demoNoticesQuery = (request: PrivateRequest) =>
  queryOptions({
    queryKey: [QUERY_KEYS.DEMO_NOTICES],
    queryFn: async () => {
      const response = await request("/admin/notifications");
      return parseResponse(DemoNoticeListSchema, response.data, "/admin/notifications");
    },
    retry: false,
  });

/** One demo account's log, oldest first, and the images it sent. */
export const demoActivityQuery = (request: PrivateRequest, id: string) =>
  queryOptions({
    queryKey: [QUERY_KEYS.DEMO_ACTIVITY, id],
    queryFn: async () => {
      const response = await request(`/admin/demo-accounts/${encodeURIComponent(id)}/activity`);
      return parseResponse(DemoActivitySchema, response.data, "/admin/demo-accounts/:id/activity");
    },
    retry: false,
  });

/** One image a demo account sent, as a data URL; gone once replaced, removed or deleted. */
export const demoImageQuery = (request: PrivateRequest, image: DemoImageRef) =>
  queryOptions({
    queryKey: [QUERY_KEYS.DEMO_IMAGE, image.accountId, image.file],
    queryFn: async () => {
      const path = `/admin/demo-accounts/${encodeURIComponent(image.accountId)}/images/${encodeURIComponent(image.file)}`;
      const response = await request(path);
      return parseResponse(DemoImageDataSchema, response.data, "/admin/demo-accounts/:id/images/:file").data;
    },
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
