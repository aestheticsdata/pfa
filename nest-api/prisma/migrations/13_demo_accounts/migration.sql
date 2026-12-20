-- Recruiter demo accounts (PFA-337). No foreign key: `DemoAccounts.userID` names a Users row
-- without a constraint, so the legacy utf8mb4_bin collation of the prod IDs never gets in the way.

-- AlterTable
ALTER TABLE `Users` ADD COLUMN `isDemo` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `DemoAccounts` (
    `ID` CHAR(36) NOT NULL,
    `number` INTEGER NOT NULL,
    `userID` CHAR(36) NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `tokenCipher` VARCHAR(255) NOT NULL,
    `label` VARCHAR(80) NULL,
    `recipientName` VARCHAR(80) NULL,
    `linkedinUrl` VARCHAR(255) NULL,
    `contactEmail` VARCHAR(250) NULL,
    `notes` VARCHAR(1000) NULL,
    `lifetimeHours` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `firstUsedAt` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `seededThrough` DATE NOT NULL,

    UNIQUE INDEX `DemoAccounts_number_key`(`number`),
    UNIQUE INDEX `DemoAccounts_userID_key`(`userID`),
    UNIQUE INDEX `DemoAccounts_tokenHash_key`(`tokenHash`),
    PRIMARY KEY (`ID`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
