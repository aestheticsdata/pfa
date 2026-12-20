import { getServerSession } from "@auth/server/getServerSession";
import Login from "@components/auth/Login";
import { ROUTES } from "@components/shared/config/constants";
import layoutText from "@text/fr/layout";
import { redirect } from "next/navigation";

import type { AuthResponse } from "@auth/interfaces/authTypes";
import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.login };

export default async function LoginPage() {
  let session: AuthResponse | null = null;
  try {
    session = await getServerSession();
  } catch {
    // If API is unreachable, keep login accessible.
  }

  if (session) {
    redirect(ROUTES.dashboard.path);
  }

  return <Login />;
}
