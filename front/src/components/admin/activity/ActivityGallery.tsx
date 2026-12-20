"use client";

import GalleryImage from "@components/admin/activity/GalleryImage";
import { CardSectionHeader } from "@components/shared/CardSectionHeader";
import { EmptyState } from "@components/shared/EmptyState";
import GlowCard from "@components/shared/GlowCard";
import useTranslations from "@i18n/useTranslations";

import type { DemoImage } from "@src/schemas/demoActivity";

interface ActivityGalleryProps {
  accountId: string;
  images: DemoImage[];
}

/**
 * The images the visitor sent (PFA-339, screens 05 and 11): a grid on a desktop, a horizontal
 * carousel on a phone, each opened full size on a click.
 */
const ActivityGallery = ({ accountId, images }: ActivityGalleryProps) => {
  const text = useTranslations("adminActivity");
  return (
    <GlowCard
      as="section"
      className="flex min-w-0 flex-col gap-4 px-5.5 py-5"
    >
      <CardSectionHeader
        title={text.activity.gallery.title}
        meta={images.length > 0 ? text.activity.gallery.meta(images.length) : undefined}
      />
      {images.length === 0 ? (
        <EmptyState>{text.activity.gallery.empty}</EmptyState>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 xl:grid-cols-3">
          {images.map((image) => (
            <GalleryImage
              key={`${image.file}-${image.at}`}
              accountId={accountId}
              image={image}
            />
          ))}
        </div>
      )}
    </GlowCard>
  );
};

export default ActivityGallery;
