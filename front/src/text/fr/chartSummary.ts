// Text summaries of the charts, read by screen readers in place of the drawing
// (PFA-326). Phrases are lower-case fragments: `summarize` joins them after the
// chart's title and capitalises the first one.

const chartSummary = {
  empty: "aucune donnée",
  total: (amount: string) => `total ${amount} €`,
  average: (amount: string) => `moyenne ${amount} €`,
  peak: (label: string, amount: string) => `maximum ${label} : ${amount} €`,
  low: (label: string, amount: string) => `minimum ${label} : ${amount} €`,
  trend: {
    up: "tendance en hausse",
    down: "tendance en baisse",
    flat: "tendance stable",
  },
  share: (label: string, amount: string, pct: string) => `${label} ${amount} € (${pct} %)`,
  others: (count: number, amount: string) => `${count} ${count > 1 ? "autres" : "autre"} ${amount} €`,
  budget: (amount: string) => `budget ${amount} €`,
  budgetUsed: (pct: string) => `${pct} % du budget utilisé`,
  budgetOver: (amount: string) => `budget dépassé de ${amount} €`,
  spent: (amount: string) => `dépensé ${amount} €`,
  today: (amount: string) => `aujourd'hui ${amount} €`,
  projection: (amount: string) => `projection fin de mois ${amount} €`,
  remainingProjection: (amount: string) => `reste du mois attendu ${amount} €`,
  named: (name: string, details: string) => `${name} (${details})`,
  dayOfYear: (day: number, days: number, pct: string) => `jour ${day} sur ${days} (${pct} %)`,
  exceptionalDays: (count: number) => `${count} ${count > 1 ? "jours exceptionnels" : "jour exceptionnel"}`,
  perDayAverage: (amount: string) => `moyenne ${amount} € par jour`,
  occurrences: (count: number) => `${count} ${count > 1 ? "occurrences" : "occurrence"}`,
  periodOf: (date: string) => `période du ${date}`,
  fromTo: (from: string, to: string) => `de ${from} à ${to}`,
  amount: (amount: string) => `${amount} €`,
  deltaVs: (delta: string, year: number, total: string) => `${delta} € par rapport à ${year} (${total} €)`,
  listItem: (label: string, amount: string) => `${label} : ${amount} €`,
  compareTotal: (year: number, amount: string) => `${year} : ${amount} €`,
  // Titles of the charts that show none of their own.
  titles: {
    yearProgress: "Avancement de l'année",
    forecastTrack: "Dépenses du mois face au budget",
  },
};

export default chartSummary;
