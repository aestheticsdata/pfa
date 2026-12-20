import { markDuplicates, sameStore } from "@contexts/price-comparison/domain/catalog-duplicates";
import {
  EmptyStoreName,
  StoreExists,
  StoreInUse,
  StoreNotFound,
  StoreSelfMerge,
} from "@contexts/price-comparison/domain/catalog-errors";
import type {
  OwnedEntry,
  StoreEntry,
  StoreRef,
} from "@contexts/price-comparison/domain/interfaces/priceComparisonTypes";
import { StoreRepository } from "@contexts/price-comparison/domain/ports/store.repository";
import { storeKeys } from "@contexts/price-comparison/domain/store-keys";
import { recogniseStore } from "@contexts/price-comparison/domain/store-name";
import type { StoreIdentity } from "@contexts/receipt-reading/domain/interfaces/receiptReadingTypes";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

/** The user's stores (PFA-218): one row per shop — name and address (PFA-219). */
@Injectable()
export class StoresService {
  constructor(
    private readonly stores: StoreRepository,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  list(ownerId: string): Promise<StoreRef[]> {
    return this.stores.list(ownerId);
  }

  /** A store read on a receipt, as the user's known shop when it is one. */
  async recognise(read: StoreIdentity | null, ownerId: string): Promise<StoreIdentity | null> {
    if (!read) return null;
    const known = recogniseStore(read, await this.stores.list(ownerId));
    return known ? { name: known.name, address: known.address } : read;
  }

  /** The store's ID for a name and address the user confirmed, created on first use. */
  async resolve(store: StoreIdentity, ownerId: string): Promise<string | null> {
    const keys = storeKeys(store);
    return keys.nameKey ? this.stores.upsert(keys, ownerId) : null;
  }

  /** The stores with their purchase counts and likely duplicates (PFA-224). */
  async usage(ownerId: string): Promise<StoreEntry[]> {
    const entries = (await this.stores.usage(ownerId)).map((store) => ({ ...store, duplicateOf: null }));
    return markDuplicates(entries, sameStore);
  }

  /** A new name or address; refused when another store already bears both — merge it instead. */
  rename(store: OwnedEntry, identity: StoreIdentity): Promise<StoreRef> {
    return this.uow.run(async () => {
      await this.assertOwned(store);
      const keys = storeKeys(identity);
      if (!keys.nameKey) throw new EmptyStoreName();
      const twin = await this.stores.twin(keys, store);
      if (twin) throw new StoreExists(twin);
      const before = await this.ref(store);
      const renamed = await this.stores.rename(store.id, keys);
      await this.activity.record({
        ownerId: store.ownerId,
        action: ACTIVITY_ACTION.updated,
        subject: ACTIVITY_SUBJECT.store,
        label: renamed.name,
        before: before && { name: before.name, address: before.address },
        after: { name: renamed.name, address: renamed.address },
      });
      return renamed;
    });
  }

  async merge(sourceId: string, targetId: string, ownerId: string): Promise<void> {
    if (sourceId === targetId) throw new StoreSelfMerge();
    await this.uow.run(async () => {
      // One after the other, on one connection: the two row locks are taken in a known order.
      await this.assertOwned({ id: sourceId, ownerId });
      await this.assertOwned({ id: targetId, ownerId });
      const source = await this.ref({ id: sourceId, ownerId });
      const target = await this.ref({ id: targetId, ownerId });
      await this.stores.merge({ sourceId, targetId, ownerId });
      await this.activity.record({
        ownerId,
        action: ACTIVITY_ACTION.merged,
        subject: ACTIVITY_SUBJECT.store,
        label: target?.name ?? null,
        before: { name: source?.name ?? null },
        after: { name: target?.name ?? null },
      });
    });
  }

  /** Only a store no spending was bought at: checked and deleted in one transaction, the row locked. */
  async remove(store: OwnedEntry): Promise<void> {
    await this.uow.run(async () => {
      await this.assertOwned(store);
      if (await this.stores.purchases(store.id)) throw new StoreInUse();
      const before = await this.ref(store);
      await this.stores.remove(store.id);
      await this.activity.record({
        ownerId: store.ownerId,
        action: ACTIVITY_ACTION.deleted,
        subject: ACTIVITY_SUBJECT.store,
        label: before?.name ?? null,
        before: before && { name: before.name, address: before.address },
      });
    });
  }

  private async ref(store: OwnedEntry): Promise<StoreRef | null> {
    return (await this.stores.list(store.ownerId)).find((ref) => ref.ID === store.id) ?? null;
  }

  private async assertOwned(store: OwnedEntry): Promise<void> {
    if (!(await this.stores.exists(store))) throw new StoreNotFound();
  }
}
