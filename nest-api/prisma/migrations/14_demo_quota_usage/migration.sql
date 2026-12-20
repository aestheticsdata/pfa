-- Recruiter demo quotas (PFA-338): what each demo account has used. Additive, no foreign key
-- (prod IDs keep a legacy collation), so it applies as is in prod.
-- CreateTable
CREATE TABLE `DemoQuotaUsage` (
    `ID` CHAR(36) NOT NULL,
    `userID` CHAR(36) NOT NULL,
    `action` VARCHAR(10) NOT NULL,
    `item` VARCHAR(20) NOT NULL,
    `itemID` VARCHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `DemoQuotaUsage_userID_action_item_itemID_key`(`userID`, `action`, `item`, `itemID`),
    PRIMARY KEY (`ID`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

