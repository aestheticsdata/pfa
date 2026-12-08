import { OVERVIEW_TEXT } from "@text/overview";

import type { CeilingHostProps } from "@components/panel/overview/interfaces/overviewTypes";

/** The machine as last read, while a test runs: who uses the CPU, and what is left. */
const CeilingHost = ({ host }: CeilingHostProps) => {
  const text = OVERVIEW_TEXT.ceilingCard;
  const items = [
    [text.cpu, `${host.cpu}%`],
    [text.app, host.appCpu === null ? text.none : `${host.appCpu}%`],
    [text.runner, `${host.runnerCpu}%`],
    [text.load, String(host.loadPerCore)],
    [text.memory, `${host.memAvailable}%`],
    [text.heap, `${host.heap}%`],
  ];
  return (
    <dl className="m-0 grid grid-cols-3 gap-x-3 gap-y-1.5 tablet:grid-cols-6">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="flex min-w-0 flex-col"
        >
          <dt className="text-tiny uppercase tracking-label text-dim">{label}</dt>
          <dd className="m-0 font-mono text-note tabular text-text">{value}</dd>
        </div>
      ))}
    </dl>
  );
};

export default CeilingHost;
