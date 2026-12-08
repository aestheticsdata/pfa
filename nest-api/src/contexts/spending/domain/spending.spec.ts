import type { NewSpending } from "@contexts/spending/domain/interfaces/spendingTypes";
import { Spending } from "@contexts/spending/domain/spending";
import { BlankSpendingLabel } from "@contexts/spending/domain/spending-errors";
import { CalendarDay } from "@shared-kernel/calendar-day";
import { Money } from "@shared-kernel/money";

const newSpending = (label: string): NewSpending => ({
  id: "s1",
  ownerId: "u1",
  date: CalendarDay.of("2026-11-16"),
  label,
  amount: Money.of(12, "EUR"),
  categoryId: null,
});

describe("Spending", () => {
  describe("record", () => {
    it("trims the label", () => {
      expect(Spending.record(newSpending("  Lunch ")).snapshot().label).toBe("Lunch");
    });

    it("refuses a label made only of spaces", () => {
      expect(() => Spending.record(newSpending("   "))).toThrow(BlankSpendingLabel);
    });
  });

  describe("revise", () => {
    it("trims the label", () => {
      const spending = Spending.record(newSpending("Lunch"));
      spending.revise({ label: " Dinner  ", amount: 20, categoryId: null });
      expect(spending.snapshot().label).toBe("Dinner");
    });

    it("refuses a label made only of spaces and keeps the previous one", () => {
      const spending = Spending.record(newSpending("Lunch"));
      expect(() => spending.revise({ label: "   ", amount: 20, categoryId: null })).toThrow(BlankSpendingLabel);
      expect(spending.snapshot().label).toBe("Lunch");
    });
  });
});
