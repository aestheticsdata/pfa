"use client";

import { ACTIVITY_ACTION } from "@components/admin/config/demoActivity";
import { changesOf, signInMethodOf } from "@components/admin/helpers/activityDisplay";
import useActivityFormat from "@components/admin/hooks/useActivityFormat";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { format, parseISO } from "date-fns";
import { Copy, Gauge, Image, ImageOff, Layers, LogIn, Pencil, Plus, ShieldAlert, Trash2, Ungroup } from "lucide-react";

import type { ActivityAction } from "@components/admin/interfaces/demoActivityTypes";
import type { DemoActivityEntry } from "@src/schemas/demoActivity";
import type { LucideIcon } from "lucide-react";

const ICONS: Record<ActivityAction, LucideIcon> = {
  [ACTIVITY_ACTION.created]: Plus,
  [ACTIVITY_ACTION.updated]: Pencil,
  [ACTIVITY_ACTION.deleted]: Trash2,
  [ACTIVITY_ACTION.merged]: Layers,
  [ACTIVITY_ACTION.ungrouped]: Ungroup,
  [ACTIVITY_ACTION.copied]: Copy,
  [ACTIVITY_ACTION.imageUploaded]: Image,
  [ACTIVITY_ACTION.imageRemoved]: ImageOff,
  [ACTIVITY_ACTION.quotaRefused]: Gauge,
  [ACTIVITY_ACTION.signedIn]: LogIn,
  [ACTIVITY_ACTION.firstSignIn]: LogIn,
  [ACTIVITY_ACTION.signInRefused]: ShieldAlert,
};

/** To review first (exc), a creation or a way in (accent), the rest neutral. */
const TINT: Partial<Record<ActivityAction, string>> = {
  [ACTIVITY_ACTION.created]: "bg-accent-bg text-accent-strong",
  [ACTIVITY_ACTION.firstSignIn]: "bg-accent-bg text-accent-strong",
  [ACTIVITY_ACTION.signedIn]: "bg-accent-bg text-accent-strong",
  [ACTIVITY_ACTION.imageUploaded]: "bg-exc-bg text-exc",
  [ACTIVITY_ACTION.quotaRefused]: "bg-exc-bg text-exc",
  [ACTIVITY_ACTION.signInRefused]: "bg-exc-bg text-exc",
};

interface ActivityEntryRowProps {
  entry: DemoActivityEntry;
}

/** One action of the log (PFA-339): what, on which record, and each field before → after. */
const ActivityEntryRow = ({ entry }: ActivityEntryRowProps) => {
  const text = useTranslations("adminActivity");
  const fmt = useActivityFormat();
  const Icon = ICONS[entry.action];
  const method = signInMethodOf(entry);
  const changes = method ? [] : changesOf(entry, fmt);

  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      <span
        aria-hidden
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-lg",
          TINT[entry.action] ?? "bg-surface-hi text-ink-3",
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium text-ink">{text.entryTitle(entry.action, entry.subject)}</span>
          <time
            dateTime={entry.at}
            className="num shrink-0 text-xs text-ink-4"
          >
            {format(parseISO(entry.at), "HH:mm")}
          </time>
        </div>
        <p className="text-sm break-words text-ink-3">
          {entry.label && <span className="text-ink-2">« {entry.label} »</span>}
          {method && <span>{text.methods[method]}</span>}
          {changes.map((change) => (
            <span key={change.key}>
              {(entry.label || changes[0] !== change) && " · "}
              {text.fields[change.key] ?? change.key}{" "}
              {change.before !== null && (
                <s className={cn("num", change.after !== null && "text-ink-4")}>{change.before}</s>
              )}
              {change.before !== null && change.after !== null && " → "}
              {change.after !== null && <span className="num text-ink">{change.after}</span>}
            </span>
          ))}
        </p>
      </div>
    </li>
  );
};

export default ActivityEntryRow;
