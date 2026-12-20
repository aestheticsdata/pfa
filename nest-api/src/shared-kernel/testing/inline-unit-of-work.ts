import { UnitOfWork } from "@shared-kernel/unit-of-work";

/** For unit tests: runs the work as is, and counts how often a transaction was asked for. */
export class InlineUnitOfWork extends UnitOfWork {
  runs = 0;

  async run<T>(work: () => Promise<T>): Promise<T> {
    this.runs += 1;
    return work();
  }
}
