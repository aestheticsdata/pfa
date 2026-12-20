import SignUp from "@components/auth/SignUp";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.signup };

export default function SignUpPage() {
  return <SignUp />;
}
