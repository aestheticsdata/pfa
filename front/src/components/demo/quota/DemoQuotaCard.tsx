"use client";

import useDemoQuotas from "@components/demo/hooks/useDemoQuotas";
import DemoQuotaMeterRow from "@components/demo/quota/DemoQuotaMeterRow";
import { CardSectionHeader } from "@components/shared/CardSectionHeader";
import GlowCard from "@components/shared/GlowCard";
import { overlineClass } from "@components/shared/Overline";
import useTranslations from "@i18n/useTranslations";

/**
 * What the demo account has used of its quotas (PFA-338, screens 08 / 13), on the dashboard of a
 * demo account only. Every other account renders nothing and never asks.
 */
const DemoQuotaCard = () => {
  const { quota } = useTranslations("demo");
  const quotas = useDemoQuotas();
  if (!quotas) return null;

  return (
    <GlowCard className="flex flex-col gap-4 px-6 py-5">
      <CardSectionHeader
        title={quota.cardTitle}
        meta={quota.cardHint}
      />
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-3">
        <div className="flex flex-col gap-3">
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
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-ink-2">{quota.edits}</span>
            <span className="num text-ink">{quota.editsValue(quotas.edits.used)}</span>
          </div>
          <span className="text-2xs text-ink-4">{quota.editsHint(quotas.edits.perItem)}</span>
        </div>
        <div className="flex flex-col gap-3 md:col-span-2">
          <span className={overlineClass}>{quota.creations}</span>
          <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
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
    </GlowCard>
  );
};

export default DemoQuotaCard;
