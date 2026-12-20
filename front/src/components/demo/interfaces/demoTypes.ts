import type { DEMO_SIGN_IN_STATE } from "@components/demo/config/demoSignIn";
import type frDemo from "@text/fr/demo";

export type DemoSignInState = (typeof DEMO_SIGN_IN_STATE)[keyof typeof DEMO_SIGN_IN_STATE];

/** The quota copy of the demo account, in the active locale (PFA-338). */
export type DemoQuotaText = (typeof frDemo)["quota"];

/** What the toast says when a demo quota refused a request. */
export interface DemoQuotaMessage {
  title: string;
  description: string;
}
