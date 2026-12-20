import { Info } from "lucide-react";

interface DemoQuotaNoticeProps {
  title: string;
  description: string;
}

/** A quota reached, said inside a form (PFA-338, screen 09): `exc`, never red; the form still saves. */
const DemoQuotaNotice = ({ title, description }: DemoQuotaNoticeProps) => (
  <div
    role="note"
    className="flex gap-2.5 rounded-md border border-exc/25 bg-exc-bg px-4 py-3"
  >
    <Info className="mt-0.5 size-4 shrink-0 text-exc" />
    <div className="flex flex-col gap-0.5">
      <span className="text-sm text-ink">{title}</span>
      <span className="text-xs text-ink-3">{description}</span>
    </div>
  </div>
);

export default DemoQuotaNotice;
