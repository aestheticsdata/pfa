import axe from "axe-core";
import { expect } from "vitest";

/**
 * Rules that can never pass in jsdom or are out of the a11y epic's scope (PFA-321):
 * - `color-contrast`: jsdom computes no layout or colours, and contrast is excluded from the epic.
 * - `region`: a component rendered alone sits in no landmark; page structure is PFA-323's job and
 *   is checked on the screens, not on isolated components.
 */
const ALWAYS_OFF = ["color-contrast", "region"];

const formatViolations = (violations: axe.Result[]) =>
  violations
    .map((violation) => {
      const targets = violation.nodes.map((node) => `    ${node.target.join(" ")}`).join("\n");
      return `[${violation.impact}] ${violation.id}: ${violation.help}\n${targets}`;
    })
    .join("\n");

/**
 * Runs axe (WCAG 2.0–2.2 A/AA + best practices) on the whole document — Radix portals render
 * dialogs and popovers into `document.body`, outside the render container — and fails with a
 * readable list of violations.
 *
 * `knownIssues` switches rules off for one test only; each entry must point at the ticket that
 * owns the fix (`// TODO(PFA-325): …` next to the call) so the list shrinks as the epic lands.
 */
export const expectNoAxeViolations = async (knownIssues: string[] = []) => {
  const disabled = [...ALWAYS_OFF, ...knownIssues];
  const results = await axe.run(document.body, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
    rules: Object.fromEntries(disabled.map((id) => [id, { enabled: false }])),
  });
  expect(results.violations, formatViolations(results.violations)).toEqual([]);
};
