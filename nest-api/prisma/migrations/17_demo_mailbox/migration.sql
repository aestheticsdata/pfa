-- A demo account's Postwell mailbox (PFA-351): its link and password sealed like the account's own.
-- Additive and nullable, no foreign key, so it applies as is in prod.
-- AlterTable
ALTER TABLE `DemoAccounts` ADD COLUMN `mailboxID` CHAR(36) NULL,
    ADD COLUMN `mailboxAddress` VARCHAR(254) NULL,
    ADD COLUMN `mailboxLogin` VARCHAR(254) NULL,
    ADD COLUMN `mailboxLinkCipher` VARCHAR(512) NULL,
    ADD COLUMN `mailboxPasswordCipher` VARCHAR(255) NULL,
    ADD COLUMN `mailboxEndsAt` DATETIME(3) NULL;
