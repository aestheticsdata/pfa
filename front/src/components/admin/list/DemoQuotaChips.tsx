import { quotaTotal } from "@components/admin/helpers/demoAccountDisplay";
import { isQuotaFull } from "@components/demo/helpers/demoQuotaMessage";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";

import type { DemoQuotas } from "@src/schemas/demoAccounts";

interface DemoQuotaChipsProps {
  quotas: DemoQuotas | null | undefined;
  /** The link is not used yet: nothing to read in them, so they step back. */
  dimmed?: boolean;
}

/**
 * What a demo account used of its quotas (PFA-338, PFA-347 screen 01): one pill per quota, its
 * figure in bold mono, in `exc` once a limit in it is reached. A dash once the account is deleted.
 */
const DemoQuotaChips = ({ quotas, dimmed = false }: DemoQuotaChipsProps) => {
  const text = useTranslations("admin");
  const words = text.list.quotas;
  if (!quotas) return <span className="text-ink-4">{words.none}</span>;

  const creations = quotaTotal(quotas.creations);
  const settings = quotaTotal(quotas.settings);
  const chips = [
    {
      key: "images",
      label: words.images,
      value: `${quotas.images.used}/${quotas.images.max}`,
      full: isQuotaFull(quotas.images),
    },
    { key: "creations", label: words.creations, value: `${creations.used}/${creations.max}`, full: creations.full },
    { key: "edits", label: words.edits, value: `${quotas.edits.used}`, full: false },
    { key: "settings", label: words.settings, value: `${settings.used}/${settings.max}`, full: settings.full },
  ];

  return (
    <div className={cn("flex flex-wrap gap-1.5", dimmed && "opacity-55")}>
      {chips.map((chip) => (
        <span
          key={chip.key}
          className={cn(
            "inline-flex items-baseline gap-1.25 rounded-sm px-1.75 py-0.75 text-2xs",
            chip.full ? "bg-exc-bg text-exc" : "bg-surface-hi text-ink-3",
          )}
        >
          {chip.label}
          <b className={cn("num font-medium", chip.full ? "text-exc" : "text-ink")}>{chip.value}</b>
        </span>
      ))}
    </div>
  );
};

export default DemoQuotaChips;
