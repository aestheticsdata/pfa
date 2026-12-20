import Categories from "@components/categories/Categories";
import Dashboard from "@components/dashboard/Dashboard";
import Exceptionals from "@components/exceptionals/Exceptionals";
import Prices from "@components/prices/Prices";
import NavBar from "@components/shared/navBar/NavBar";
import Spendings from "@components/spendings/Spendings";
import Statistics from "@components/statistics/Statistics";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { renderWithProviders } from "@src/test/a11y/renderWithProviders";
import { describe, it } from "vitest";

// The API never answers in these tests (see setup.ts): each screen is checked in its loading state.
describe("private screens — axe", () => {
  it("nav bar", async () => {
    renderWithProviders(<NavBar />);
    await expectNoAxeViolations();
  });

  it("dashboard", async () => {
    renderWithProviders(<Dashboard />);
    await expectNoAxeViolations();
  });

  it("spendings", async () => {
    renderWithProviders(<Spendings />);
    await expectNoAxeViolations();
  });

  it("categories", async () => {
    renderWithProviders(<Categories />);
    await expectNoAxeViolations();
  });

  it("exceptionals", async () => {
    renderWithProviders(<Exceptionals />);
    await expectNoAxeViolations();
  });

  it("prices", async () => {
    renderWithProviders(<Prices />);
    await expectNoAxeViolations();
  });

  it("statistics", async () => {
    renderWithProviders(<Statistics />);
    await expectNoAxeViolations();
  });
});
