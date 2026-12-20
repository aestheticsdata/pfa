"use client";

import useSummaryFormat from "@lib/dataviz/useSummaryFormat";

import type { ChartValue } from "@lib/dataviz/interfaces/chartSummaryTypes";

interface ChartValueListProps {
  values: ChartValue[];
}

/**
 * The figures of a chart as a visually hidden list, for screen readers — only
 * where the chart's one-line summary cannot carry them all (PFA-326).
 */
const ChartValueList = ({ values }: ChartValueListProps) => {
  const { text, amount } = useSummaryFormat();
  return (
    <ul className="sr-only">
      {values.map((v) => (
        <li key={v.label}>{text.listItem(v.label, amount(v.value))}</li>
      ))}
    </ul>
  );
};

export default ChartValueList;
