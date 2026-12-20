import type { DEMO_SIGN_IN_STATE } from "@components/demo/config/demoSignIn";

export type DemoSignInState = (typeof DEMO_SIGN_IN_STATE)[keyof typeof DEMO_SIGN_IN_STATE];
