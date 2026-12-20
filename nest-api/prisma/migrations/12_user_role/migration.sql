-- The account role (PFA-336): synced from ADMIN_EMAIL at every API boot. No foreign key, no index.
-- AlterTable
ALTER TABLE `Users` ADD COLUMN `role` VARCHAR(10) NOT NULL DEFAULT 'user';
