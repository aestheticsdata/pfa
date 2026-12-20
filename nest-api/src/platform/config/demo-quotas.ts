/**
 * What a recruiter demo account may do over its whole lifetime (PFA-338). Sample data never counts;
 * the admin's account and normal accounts have no quota at all.
 *
 * - `creations`: per kind of item (4 spendings, 4 recurrings, 4 categories…). Deleting an item
 *   never frees a slot.
 * - `editsPerItem`: each item, sample or created, can be edited this many times; deleting is free.
 * - `settingChanges`: per setting (the weekly ceiling, the month's initial amount).
 * - `images`: receipt images uploaded, each at most `imageBytes`.
 */
export const DEMO_QUOTA_LIMITS = {
  creations: 4,
  editsPerItem: 1,
  settingChanges: 4,
  images: 3,
  imageBytes: 10 * 1024 * 1024,
} as const;
