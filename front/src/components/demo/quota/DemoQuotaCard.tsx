"use client";

import useDemoQuotas from "@components/demo/hooks/useDemoQuotas";
import DemoQuotaMeterRow from "@components/demo/quota/DemoQuotaMeterRow";
import { CardTitle } from "@components/shared/CardSectionHeader";
import { overlineClass } from "@components/shared/Overline";
import useTranslations from "@i18n/useTranslations";

/**
 * What the demo account has used of its quotas (PFA-338, screens 08 / 13), on the dashboard of a
 * demo account only. Every other account renders nothing and never asks. Compact and tinted like
 * the demo banner, not a GlowCard: it is about the demo, not part of the app (PFA-345).
 */
const DemoQuotaCard = () => {
  const { quota } = useTranslations("demo");
  const quotas = useDemoQuotas();
  if (!quotas) return null;

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-exc/25 bg-exc-bg px-5 py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <CardTitle className="text-sm">{quota.cardTitle}</CardTitle>
        <span className="text-2xs text-ink-4">{quota.cardHint}</span>
      </div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-2.5 md:grid-cols-3">
        <div className="flex flex-col gap-2">
          <DemoQuotaMeterRow
            label={quota.images}
            meter={quotas.images}
          />
          {quotas.settings.map((meter) => (
            <DemoQuotaMeterRow
              key={meter.item}
              label={quota.items[meter.item]}
              meter={meter}
            />
          ))}
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-ink-2">{quota.edits}</span>
            <span className="num text-ink">{quota.editsValue(quotas.edits.used)}</span>
          </div>
          <span className="text-2xs text-ink-4">{quota.editsHint(quotas.edits.perItem)}</span>
        </div>
        <div className="flex flex-col gap-2 md:col-span-2">
          <span className={overlineClass}>{quota.creations}</span>
          <div className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
            {quotas.creations.map((meter) => (
              <DemoQuotaMeterRow
                key={meter.item}
                label={quota.items[meter.item]}
                meter={meter}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DemoQuotaCard;
