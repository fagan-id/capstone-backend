-- Menambah kolom nilai_pemicu pada kategori_asesmen untuk konfigurasi dinamis checkbox ya_tidak Level 1
-- dan membuat tabel activity_logs untuk feed aktivitas Dashboard Super Admin.
ALTER TABLE `kategori_asesmen` ADD COLUMN `nilai_pemicu` VARCHAR(100) NULL;

CREATE TABLE `activity_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kategori` VARCHAR(30) NOT NULL,
    `aktivitas` VARCHAR(150) NOT NULL,
    `detail` VARCHAR(255) NOT NULL,
    `status` VARCHAR(50) NOT NULL,
    `badge_color` VARCHAR(20) NOT NULL,
    `entitas_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_logs_kategori_created_at_idx`(`kategori`, `created_at`),
    INDEX `activity_logs_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
