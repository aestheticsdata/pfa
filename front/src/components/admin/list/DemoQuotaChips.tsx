import { isQuotaFull } from "@components/demo/helpers/demoQuotaMessage";
import { Badge } from "@components/ui/badge";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";

import type { DemoQuotaMeter, DemoQuotas } from "@src/schemas/demoAccounts";

interface DemoQuotaChipsProps {
  quotas: DemoQuotas | null | undefined;
}

/** The meters of one group, summed into one figure. */
const total = (meters: DemoQuotaMeter[]) => ({
  used: meters.reduce((sum, meter) => sum + meter.used, 0),
  max: meters.reduce((sum, meter) => sum + meter.max, 0),
  full: meters.some(isQuotaFull),
});

/**
 * What a demo account used of its quotas (PFA-338, screen 01): one chip per quota, in `exc` once a
 * limit in it is reached. A dash once the account is deleted.
 */
const DemoQuotaChips = ({ quotas }: DemoQuotaChipsProps) => {
  const text = useTranslations("admin");
  const words = text.list.quotas;
  if (!quotas) return <span className="text-ink-4">{words.none}</span>;

  const creations = total(quotas.creations);
  const settings = total(quotas.settings);
  const chips = [
    {
      key: "images",
      label: `${words.images} ${quotas.images.used}/${quotas.images.max}`,
      full: isQuotaFull(quotas.images),
    },
    { key: "creations", label: `${words.creations} ${creations.used}/${creations.max}`, full: creations.full },
    { key: "edits", label: `${words.edits} ${quotas.edits.used}`, full: false },
    { key: "settings", label: `${words.settings} ${settings.used}/${settings.max}`, full: settings.full },
  ];

  return (
    <div className="flex max-w-64 flex-wrap gap-1.5">
      {chips.map((chip) => (
        <Badge
          key={chip.key}
          variant="outline"
          className={cn("num", chip.full ? "border-transparent bg-exc-bg text-exc" : "border-line text-ink-3")}
        >
          {chip.label}
        </Badge>
      ))}
    </div>
  );
};

export default DemoQuotaChips;
