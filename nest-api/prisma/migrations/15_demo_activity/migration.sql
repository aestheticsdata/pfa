-- Demo activity log and admin notifications (PFA-339). Two new tables, no foreign key: their
-- `demoAccountID` names a DemoAccounts row without a constraint, like the rest of the demo tables.

-- CreateTable
CREATE TABLE `DemoActivities` (
    `ID` CHAR(36) NOT NULL,
    `demoAccountID` CHAR(36) NOT NULL,
    `at` DATETIME(3) NOT NULL,
    `action` VARCHAR(20) NOT NULL,
    `subject` VARCHAR(20) NOT NULL,
    `label` VARCHAR(100) NULL,
    `before` JSON NULL,
    `after` JSON NULL,

    INDEX `DemoActivities_demoAccountID_at_idx`(`demoAccountID`, `at`),
    PRIMARY KEY (`ID`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DemoNotifications` (
    `ID` CHAR(36) NOT NULL,
    `demoAccountID` CHAR(36) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `startedAt` DATETIME(3) NOT NULL,
    `lastAt` DATETIME(3) NOT NULL,
    `summary` JSON NOT NULL,
    `readAt` DATETIME(3) NULL,

    INDEX `DemoNotifications_demoAccountID_lastAt_idx`(`demoAccountID`, `lastAt`),
    INDEX `DemoNotifications_readAt_idx`(`readAt`),
    PRIMARY KEY (`ID`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

