import ForgotPassword from "@components/auth/ForgotPassword";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.forgotPassword };

export default function ForgotPasswordPage() {
  return <ForgotPassword />;
}
