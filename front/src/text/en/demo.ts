import type frDemo from "@text/fr/demo";

const demo: typeof frDemo = {
  signingIn: "Signing into the demo account…",
  invalidTitle: "Invalid demo link",
  invalidBody: "This link does not exist, or its account was deleted.",
  tooManyAttempts: "Too many attempts. Try again in a few minutes.",
  genericError: "Sign-in failed. Try again later.",
  toLogin: "Go to sign-in",
  banner: {
    title: "Demo account",
    deletesOn: "— data deleted on",
    left: (duration: string) => `${duration} left`,
    pending: "— sample data, deleted at the end of the demo",
  },
};

export default demo;
