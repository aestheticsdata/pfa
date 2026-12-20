"use client";

import AuthCard from "@components/auth/AuthCard";
import { DEMO_SIGN_IN_STATE } from "@components/demo/config/demoSignIn";
import useDemoSignIn from "@components/demo/hooks/useDemoSignIn";
import { ROUTES } from "@components/shared/config/constants";
import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { LoaderCircle } from "lucide-react";
import Link from "next/link";

interface DemoSignInProps {
  token: string;
}

/** The demo link's landing (PFA-337): signing in, or why it could not. */
const DemoSignIn = ({ token }: DemoSignInProps) => {
  const text = useTranslations("demo");
  const state = useDemoSignIn(token);

  if (state === DEMO_SIGN_IN_STATE.signingIn) {
    return (
      <AuthCard>
        <p
          role="status"
          className="flex items-center justify-center gap-2.5 text-sm text-ink-2"
        >
          <LoaderCircle className="size-4 animate-spin text-accent-strong" />
          {text.signingIn}
        </p>
      </AuthCard>
    );
  }

  const message =
    state === DEMO_SIGN_IN_STATE.invalid
      ? text.invalidBody
      : state === DEMO_SIGN_IN_STATE.throttled
        ? text.tooManyAttempts
        : text.genericError;

  return (
    <AuthCard>
      <div
        role="alert"
        className="flex flex-col items-center gap-3 text-center"
      >
        <h1 className="text-lg font-semibold text-ink">{text.invalidTitle}</h1>
        <p className="text-sm text-ink-3">{message}</p>
        <Button
          asChild
          variant="muted"
          className="mt-2"
        >
          <Link href={ROUTES.login.path}>{text.toLogin}</Link>
        </Button>
      </div>
    </AuthCard>
  );
};

export default DemoSignIn;
