import About from "@components/about/About";
import ForgotPassword from "@components/auth/ForgotPassword";
import Login from "@components/auth/Login";
import SignUp from "@components/auth/SignUp";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { renderWithProviders } from "@src/test/a11y/renderWithProviders";
import { describe, it } from "vitest";

describe("public screens — axe", () => {
  it("login", async () => {
    renderWithProviders(<Login />);
    await expectNoAxeViolations();
  });

  it("sign up", async () => {
    renderWithProviders(<SignUp />);
    await expectNoAxeViolations();
  });

  it("forgot password", async () => {
    renderWithProviders(<ForgotPassword />);
    await expectNoAxeViolations();
  });

  it("about", async () => {
    renderWithProviders(<About />);
    await expectNoAxeViolations();
  });
});
