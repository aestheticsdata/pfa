import { TREND_DIRECTION } from "@lib/dataviz/constants";
import {
  describeExtremes,
  describeSeries,
  describeShares,
  labelValues,
  seriesStats,
  shareBreakdown,
  summarize,
  trendOf,
} from "@lib/dataviz/summary";
import { formatEuro0, formatPct1 } from "@lib/format";
import frChartSummary from "@text/fr/chartSummary";
import { describe, expect, it } from "vitest";

import type { SummaryFormat } from "@lib/dataviz/interfaces/chartSummaryTypes";

// fr-FR groups thousands with a narrow no-break space: normalise to a plain one.
const plain = (s: string) => s.replace(/\s/g, " ");

const fmt: SummaryFormat = {
  text: frChartSummary,
  amount: (n: number) => formatEuro0(n, "fr-FR"),
  pct: (n: number) => formatPct1(n, "fr-FR"),
};

const months = [
  { label: "janvier", value: 400 },
  { label: "février", value: 900 },
  { label: "mars", value: 200 },
  { label: "avril", value: 600 },
];

describe("labelValues", () => {
  it("pairs values with labels, numbering any value past the labels", () => {
    expect(labelValues([1, 2], ["a"])).toEqual([
      { label: "a", value: 1 },
      { label: "2", value: 2 },
    ]);
  });
});

describe("trendOf", () => {
  it("reads a rise, a fall and a near-equal pair", () => {
    expect(trendOf(100, 150)).toBe(TREND_DIRECTION.up);
    expect(trendOf(150, 100)).toBe(TREND_DIRECTION.down);
    expect(trendOf(100, 103)).toBe(TREND_DIRECTION.flat);
  });

  it("calls an all-zero series flat", () => {
    expect(trendOf(0, 0)).toBe(TREND_DIRECTION.flat);
  });
});

describe("seriesStats", () => {
  it("returns null for an empty series", () => {
    expect(seriesStats([])).toBeNull();
  });

  it("finds total, average, extremes and trend", () => {
    const stats = seriesStats(months);
    expect(stats).toMatchObject({
      total: 2100,
      average: 525,
      peak: { label: "février", value: 900 },
      low: { label: "mars", value: 200 },
      first: { label: "janvier" },
      last: { label: "avril" },
      trend: TREND_DIRECTION.up,
    });
  });

  it("keeps the first of equal extremes", () => {
    const stats = seriesStats([
      { label: "a", value: 5 },
      { label: "b", value: 5 },
    ]);
    expect(stats?.peak.label).toBe("a");
    expect(stats?.low.label).toBe("a");
  });
});

describe("shareBreakdown", () => {
  it("keeps the largest positive values, largest first, and sums the rest", () => {
    const breakdown = shareBreakdown(
      [
        { label: "a", value: 100 },
        { label: "b", value: 300 },
        { label: "c", value: 0 },
        { label: "d", value: 50 },
        { label: "e", value: 50 },
      ],
      2,
    );
    expect(breakdown.top.map((v) => v.label)).toEqual(["b", "a"]);
    expect(breakdown.top[0].share).toBeCloseTo(60);
    expect(breakdown.othersCount).toBe(2);
    expect(breakdown.othersValue).toBe(100);
  });
});

describe("describeSeries", () => {
  it("names the peak, the low and the trend", () => {
    const stats = seriesStats(months);
    expect(stats).not.toBeNull();
    if (stats) {
      expect(describeSeries(stats, fmt)).toBe("maximum février : 900 €, minimum mars : 200 €, tendance en hausse");
    }
  });
});

describe("describeExtremes", () => {
  it("names the peak and the low, without a trend", () => {
    const stats = seriesStats(months);
    expect(stats && describeExtremes(stats, fmt)).toBe("maximum février : 900 €, minimum mars : 200 €");
  });
});

describe("describeShares", () => {
  it("lists each share and the others", () => {
    const text = describeShares(
      shareBreakdown(
        [
          { label: "Courses", value: 1500 },
          { label: "Loisirs", value: 500 },
          { label: "Divers", value: 1000 },
        ],
        2,
      ),
      fmt,
    );
    expect(plain(text)).toBe("Courses 1 500 € (50,0 %), Divers 1 000 € (33,3 %), 1 autre 500 €");
  });
});

describe("summarize", () => {
  it("puts the phrases after the title, capitalised, with a full stop", () => {
    expect(summarize("Dépenses 2026", ["total 10 €", false, "", "tendance stable"])).toBe(
      "Dépenses 2026. Total 10 €, tendance stable.",
    );
  });

  it("returns the bare title when nothing is left to say", () => {
    expect(summarize("Dépenses 2026", [null, undefined])).toBe("Dépenses 2026");
  });
});
