import { AuthProvider } from "@auth/context/AuthContext";
import { LocaleProvider } from "@i18n/LocaleContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

import type { ReactElement } from "react";

/**
 * Renders a component inside the app's client providers (locale, auth, React Query, nuqs), without the
 * theme and toaster. Queries never retry, so a screen without a mocked API stays in its loading
 * state instead of looping.
 */
export const renderWithProviders = (ui: ReactElement) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <NuqsTestingAdapter>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <AuthProvider>{ui}</AuthProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
};
