"use client";

import { demoImageQuery } from "@components/admin/services/demoActivityQueries";
import { Dialog, DialogContent, DialogTitle } from "@components/ui/dialog";
import useRequestHelper from "@helpers/useRequestHelper";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { useState } from "react";

import type { DemoImage } from "@src/schemas/demoActivity";

interface GalleryImageProps {
  accountId: string;
  image: DemoImage;
}

/** One image a demo account sent (PFA-339): large enough to review, full size on a click. */
const GalleryImage = ({ accountId, image }: GalleryImageProps) => {
  const text = useTranslations("adminActivity");
  const dateLocale = useDateLocale();
  const { privateRequest } = useRequestHelper();
  const query = useQuery(demoImageQuery(privateRequest, { accountId, file: image.file }));
  const [open, setOpen] = useState(false);
  const caption = [image.file, format(parseISO(image.at), "d MMM HH:mm", { locale: dateLocale }), image.label]
    .filter(Boolean)
    .join(" · ");

  return (
    <figure className="flex w-64 shrink-0 flex-col gap-2 sm:w-auto">
      {query.data ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={text.activity.gallery.open(image.file)}
          className="overflow-hidden rounded-lg border border-line bg-surface-hi"
        >
          {/* biome-ignore lint/performance/noImgElement: a data URL from the API, nothing for next/image to optimise. */}
          <img
            src={query.data}
            alt={text.activity.gallery.alt(image.file)}
            className="aspect-3/4 w-full object-cover"
          />
        </button>
      ) : (
        <div className="grid aspect-3/4 place-items-center rounded-lg border border-dashed border-line px-4 text-center text-xs text-ink-4">
          {query.isPending ? text.activity.gallery.loading : text.activity.gallery.gone}
        </div>
      )}
      <figcaption className="text-xs break-words text-ink-3">{caption}</figcaption>
      {query.data && (
        <Dialog
          open={open}
          onOpenChange={setOpen}
        >
          <DialogContent className="max-h-[92dvh] overflow-y-auto border-line bg-surface-elev p-3 sm:max-w-3xl">
            <DialogTitle className="sr-only">{text.activity.gallery.alt(image.file)}</DialogTitle>
            {/* biome-ignore lint/performance/noImgElement: a data URL from the API, nothing for next/image to optimise. */}
            <img
              src={query.data}
              alt={text.activity.gallery.alt(image.file)}
              className="h-auto w-full rounded-md"
            />
          </DialogContent>
        </Dialog>
      )}
    </figure>
  );
};

export default GalleryImage;
