-- What Keepsake, the owner's registry of accounts, still has to hear of (PFA-358).
-- Additive with defaults, so it applies as is in prod, under the version that is live: what that version
-- creates waits to be told too. The accounts that exist are told once; the deleted ones never were anybody's news.
-- AlterTable
ALTER TABLE `DemoAccounts` ADD COLUMN `keepsakePending` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `keepsakeChangedAt` DATETIME(3) NULL;

UPDATE `DemoAccounts` SET `keepsakePending` = false WHERE `deletedAt` IS NOT NULL;
