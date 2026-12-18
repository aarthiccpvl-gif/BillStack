-- Keep failed file removals durable so a transient disk/object-store error does
-- not leave an invisible orphan with no retry path.
CREATE TABLE `storage_cleanup_jobs` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `storage_key` VARCHAR(500) NOT NULL,
    `attempt_count` INTEGER NOT NULL DEFAULT 0,
    `last_error` VARCHAR(500) NULL,
    `next_attempt_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    UNIQUE INDEX `storage_cleanup_jobs_storage_key_key` (`storage_key`),
    INDEX `storage_cleanup_jobs_next_attempt_at_created_at_idx` (`next_attempt_at`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
