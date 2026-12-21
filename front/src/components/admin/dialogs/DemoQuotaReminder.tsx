import { DEMO_QUOTA_LIMITS } from "@components/demo/config/demoQuota";
import useTranslations from "@i18n/useTranslations";

/**
 * What the new account will be allowed (PFA-347, screen 02): the API's real limits, read-only — they
 * are not set per link.
 */
const DemoQuotaReminder = () => {
  const { form } = useTranslations("admin");
  const tiles = [
    { key: "images", value: DEMO_QUOTA_LIMITS.images, unit: form.quotaUnits.images },
    { key: "creations", value: DEMO_QUOTA_LIMITS.creations, unit: form.quotaUnits.creations },
    { key: "edits", value: DEMO_QUOTA_LIMITS.editsPerItem, unit: form.quotaUnits.edits },
    { key: "settings", value: DEMO_QUOTA_LIMITS.settingChanges, unit: form.quotaUnits.settings },
  ];

  return (
    <section
      aria-label={form.quotasTitle}
      className="flex flex-col gap-2.5"
    >
      <h3 className="text-xs text-ink-3">{form.quotasTitle}</h3>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div
            key={tile.key}
            className="flex flex-col-reverse gap-0.5 rounded-md border border-line-soft bg-tile-bg px-3 py-2.5"
          >
            {/* The term first for screen readers; the figure drawn on top. */}
            <dt className="text-2xs text-ink-3">{tile.unit}</dt>
            <dd className="num text-lg text-ink">{tile.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export default DemoQuotaReminder;
