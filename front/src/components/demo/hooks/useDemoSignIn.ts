"use client";

import useCredentials from "@auth/helpers/useCredentials";
import { DEMO_SIGN_IN_STATE } from "@components/demo/config/demoSignIn";
import { isApiError } from "@helpers/http";
import useRequestHelper from "@helpers/useRequestHelper";
import { AuthResponseSchema } from "@src/schemas/auth";
import { parseResponse } from "@src/schemas/parseResponse";
import { useEffect, useRef, useState } from "react";

import type { DemoSignInState } from "@components/demo/interfaces/demoTypes";

const HTTP_UNAUTHORIZED = 401;
const HTTP_TOO_MANY = 429;

/**
 * Posts the link's token once (PFA-337) — in the body, so it stays out of the API's access log —
 * then lands on the dashboard of that demo account, like a sign-in.
 */
const useDemoSignIn = (token: string): DemoSignInState => {
  const { request } = useRequestHelper();
  const { setCredentials } = useCredentials();
  const [state, setState] = useState<DemoSignInState>(DEMO_SIGN_IN_STATE.signingIn);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    request("/demo/sessions", { method: "POST", data: { token } })
      .then((response) => setCredentials(parseResponse(AuthResponseSchema, response.data, "/demo/sessions")))
      .catch((error: unknown) => {
        const status = isApiError(error) ? error.response.status : undefined;
        setState(
          status === HTTP_UNAUTHORIZED
            ? DEMO_SIGN_IN_STATE.invalid
            : status === HTTP_TOO_MANY
              ? DEMO_SIGN_IN_STATE.throttled
              : DEMO_SIGN_IN_STATE.failed,
        );
      });
  }, [request, setCredentials, token]);

  return state;
};

export default useDemoSignIn;
