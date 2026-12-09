-- MICR is printed on the payment block of an Indian invoice alongside IFSC, and
-- the house template carries it. Nullable: it is meaningless for a foreign account.
ALTER TABLE `company_bank_accounts` ADD COLUMN `micr` VARCHAR(20) NULL AFTER `swift`;
