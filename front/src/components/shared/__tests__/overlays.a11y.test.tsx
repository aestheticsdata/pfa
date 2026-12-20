import DemoAccountDialog from "@components/admin/dialogs/DemoAccountDialog";
import CategoryFormModal from "@components/categories/CategoryFormModal";
import { CATEGORY_FORM_MODE } from "@components/categories/config/constants";
import MonthPickerPopover from "@components/dashboard/MonthPickerPopover";
import DatePickerWrapper from "@components/datePickerWrapper/DatePickerWrapper";
import ExceptionalModal from "@components/exceptionals/ExceptionalModal";
import ConfirmDeleteDialog from "@components/shared/ConfirmDeleteDialog";
import SharedLoginForm from "@components/shared/sharedLoginForm/SharedLoginForm";
import SpendingModal from "@components/spendings/common/spendingModal/SpendingModal";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { renderWithProviders } from "@src/test/a11y/renderWithProviders";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const MONTH = new Date(2026, 5, 1);

describe("modals — axe", () => {
  it("confirm delete dialog", async () => {
    renderWithProviders(
      <ConfirmDeleteDialog
        open
        onOpenChange={vi.fn()}
        title="Delete"
        onConfirm={vi.fn()}
      />,
    );
    await expectNoAxeViolations();
  });

  it("category form modal", async () => {
    renderWithProviders(
      <CategoryFormModal
        open
        onOpenChange={vi.fn()}
        mode={CATEGORY_FORM_MODE.create}
        onSubmit={vi.fn()}
      />,
    );
    await expectNoAxeViolations();
  });

  it("spending modal", async () => {
    renderWithProviders(
      <SpendingModal
        closeModal={vi.fn()}
        spending={null}
        isEditing={false}
        date={MONTH}
      />,
    );
    await screen.findByRole("dialog");
    await expectNoAxeViolations();
  });

  it("demo account dialog, with the custom lifetime open (PFA-337)", async () => {
    renderWithProviders(
      <DemoAccountDialog
        account={null}
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole("dialog");
    await expectNoAxeViolations();
    fireEvent.click(screen.getByRole("button", { name: /^(Autre|Other)$/ }));
    await expectNoAxeViolations();
  });

  it("exceptional modal", async () => {
    renderWithProviders(
      <ExceptionalModal
        closeModal={vi.fn()}
        item={null}
        existingCategories={[{ name: "travel", color: "#84c4f5" }]}
      />,
    );
    await screen.findByRole("dialog");
    await expectNoAxeViolations();
  });
});

describe("popovers and date pickers — axe", () => {
  it("week picker, closed then open", async () => {
    renderWithProviders(<DatePickerWrapper />);
    await expectNoAxeViolations();
    fireEvent.click(screen.getByTestId("week-picker"));
    await screen.findByRole("dialog");
    await expectNoAxeViolations();
  });

  it("month picker, closed then open", async () => {
    renderWithProviders(
      <MonthPickerPopover
        month={MONTH}
        currentMonthStart={MONTH}
        onSelectMonth={vi.fn()}
      />,
    );
    await expectNoAxeViolations();
    fireEvent.click(screen.getByTestId("month-picker"));
    await screen.findByRole("dialog");
    await expectNoAxeViolations();
  });
});

describe("forms — axe", () => {
  it("sign-up form with validation errors", async () => {
    renderWithProviders(
      <SharedLoginForm
        onSubmit={vi.fn()}
        buttonTitle="Submit"
        displayEmailField
        displayPasswordField
        displayConfirmPasswordField
        displayCurrencyField
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).not.toBe(""));
    await expectNoAxeViolations();
  });
});
