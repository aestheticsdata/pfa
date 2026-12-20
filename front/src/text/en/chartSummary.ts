import type frChartSummary from "@text/fr/chartSummary";

const chartSummary: typeof frChartSummary = {
  empty: "no data",
  total: (amount: string) => `total ${amount} €`,
  average: (amount: string) => `average ${amount} €`,
  peak: (label: string, amount: string) => `highest ${label}: ${amount} €`,
  low: (label: string, amount: string) => `lowest ${label}: ${amount} €`,
  trend: {
    up: "trending up",
    down: "trending down",
    flat: "stable trend",
  },
  share: (label: string, amount: string, pct: string) => `${label} ${amount} € (${pct}%)`,
  others: (count: number, amount: string) => `${count} ${count > 1 ? "others" : "other"} ${amount} €`,
  budget: (amount: string) => `budget ${amount} €`,
  budgetUsed: (pct: string) => `${pct}% of the budget used`,
  budgetOver: (amount: string) => `budget exceeded by ${amount} €`,
  spent: (amount: string) => `spent ${amount} €`,
  today: (amount: string) => `today ${amount} €`,
  projection: (amount: string) => `end-of-month projection ${amount} €`,
  remainingProjection: (amount: string) => `rest of the month expected ${amount} €`,
  named: (name: string, details: string) => `${name} (${details})`,
  dayOfYear: (day: number, days: number, pct: string) => `day ${day} of ${days} (${pct}%)`,
  exceptionalDays: (count: number) => `${count} exceptional ${count > 1 ? "days" : "day"}`,
  perDayAverage: (amount: string) => `average ${amount} € a day`,
  occurrences: (count: number) => `${count} ${count > 1 ? "occurrences" : "occurrence"}`,
  periodOf: (date: string) => `period of ${date}`,
  fromTo: (from: string, to: string) => `from ${from} to ${to}`,
  amount: (amount: string) => `${amount} €`,
  deltaVs: (delta: string, year: number, total: string) => `${delta} € compared with ${year} (${total} €)`,
  listItem: (label: string, amount: string) => `${label}: ${amount} €`,
  compareTotal: (year: number, amount: string) => `${year}: ${amount} €`,
  titles: {
    yearProgress: "Progress through the year",
    forecastTrack: "Month's spending against the budget",
  },
};

export default chartSummary;
