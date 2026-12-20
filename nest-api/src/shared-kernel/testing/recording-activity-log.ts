import { ActivityLog } from "@shared-kernel/activity-log";
import type { ActivityEntry } from "@shared-kernel/interfaces/sharedKernelTypes";

/** A driven adapter for unit tests (PFA-339): every reported action, in order. */
export class RecordingActivityLog extends ActivityLog {
  readonly entries: ActivityEntry[] = [];

  async record(entry: ActivityEntry): Promise<void> {
    this.entries.push(entry);
  }
}
