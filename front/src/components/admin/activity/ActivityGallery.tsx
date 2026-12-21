"use client";

import GalleryImage from "@components/admin/activity/GalleryImage";
import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { DEMO_QUOTA_LIMITS } from "@components/demo/config/demoQuota";
import { CardSectionHeader } from "@components/shared/CardSectionHeader";
import { EmptyState } from "@components/shared/EmptyState";
import GlowCard from "@components/shared/GlowCard";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";

import type { DemoAccount } from "@src/schemas/demoAccounts";
import type { DemoImage } from "@src/schemas/demoActivity";

interface ActivityGalleryProps {
  account: DemoAccount;
  images: DemoImage[];
  className?: string;
}

/**
 * The images the visitor sent (PFA-339, screens 05 and 11): a grid on a desktop, a horizontal
 * carousel on a phone, each opened full size on a click. While the account can still send some, a
 * dashed slot stands for each image left in its quota (PFA-347).
 */
const ActivityGallery = ({ account, images, className }: ActivityGalleryProps) => {
  const text = useTranslations("adminActivity");
  const max = account.quotas?.images.max ?? DEMO_QUOTA_LIMITS.images;
  const live = account.status === DEMO_STATUS.pending || account.status === DEMO_STATUS.active;
  // Ranks of the slots still free: 3/3 when two were sent out of three.
  const freeRanks = live
    ? Array.from({ length: Math.max(0, max - images.length) }, (_, i) => images.length + i + 1)
    : [];

  return (
    <GlowCard
      as="section"
      className={cn("flex min-w-0 flex-col gap-4 px-5.5 py-5", className)}
    >
      <CardSectionHeader
        title={text.activity.gallery.title}
        meta={live || images.length > 0 ? `${images.length}/${max}` : undefined}
      />
      {images.length === 0 && freeRanks.length === 0 ? (
        <EmptyState>{text.activity.gallery.empty}</EmptyState>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 xl:grid-cols-3">
          {images.map((image) => (
            <GalleryImage
              key={`${image.file}-${image.at}`}
              accountId={account.id}
              image={image}
            />
          ))}
          {freeRanks.map((rank) => (
            <div
              key={rank}
              className="grid aspect-3/4 w-64 shrink-0 place-items-center rounded-lg border border-dashed border-line px-4 text-center text-xs text-ink-4 sm:w-auto"
            >
              {text.activity.gallery.freeSlot(rank, max)}
            </div>
          ))}
        </div>
      )}
    </GlowCard>
  );
};

export default ActivityGallery;
