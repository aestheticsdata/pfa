-- Demo credentials retrievable by the admin (PFA-343): the password, sealed like the link's
-- token. Additive and nullable, no foreign key, so it applies as is in prod.
-- AlterTable
ALTER TABLE `DemoAccounts` ADD COLUMN `passwordCipher` VARCHAR(255) NULL;
