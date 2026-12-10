-- MySQL Schema for Khosla Stone Kidney & Surgical Centre (Next.js)

CREATE DATABASE IF NOT EXISTS `khoslastonekidney`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `khoslastonekidney`;

CREATE TABLE IF NOT EXISTS `pages` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(255) NOT NULL,
  `url` VARCHAR(512) NOT NULL,
  `final_url` VARCHAR(512) NOT NULL,
  `category` ENUM('core', 'location', 'specialty', 'blog', 'other') NOT NULL DEFAULT 'other',
  `is_redirect` TINYINT(1) NOT NULL DEFAULT 0,

  -- Dynamic SEO Fields (rendered strictly inside <head>)
  `seo_title` VARCHAR(512) NOT NULL DEFAULT '',
  `seo_description` TEXT NULL,
  `seo_keywords` TEXT NULL,
  `canonical_url` VARCHAR(512) NOT NULL DEFAULT '',
  `robots` VARCHAR(128) NOT NULL DEFAULT 'index, follow',
  `og_json` JSON NULL,
  `twitter_json` JSON NULL,
  `other_meta_json` JSON NULL,
  `json_ld_schemas` JSON NULL,
  `head_scripts` LONGTEXT NULL,

  -- Content & Styles (styles & extra_css rendered inside <head>; main_html inside <body>)
  `h1` VARCHAR(512) NOT NULL DEFAULT '',
  `headings_json` JSON NULL,
  `breadcrumbs_json` JSON NULL,
  `word_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `plain_text` LONGTEXT NULL,
  `main_html` LONGTEXT NULL,
  `inline_styles_json` JSON NULL,
  `extra_css_json` JSON NULL,
  `article_meta_json` JSON NULL,
  `article_html` LONGTEXT NULL,
  `images_json` JSON NULL,
  `links_json` JSON NULL,

  -- Sitemap Fields
  `sitemap_lastmod` VARCHAR(64) NULL,
  `sitemap_changefreq` VARCHAR(32) NULL DEFAULT 'weekly',
  `sitemap_priority` DECIMAL(3,2) NULL DEFAULT 0.80,

  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_pages_slug` (`slug`),
  KEY `idx_pages_category_redirect` (`category`, `is_redirect`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `redirects` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `source_path` VARCHAR(512) NOT NULL,
  `destination_path` VARCHAR(512) NOT NULL,
  `permanent` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_redirects_source` (`source_path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `site_settings` (
  `setting_key` VARCHAR(128) NOT NULL,
  `setting_value` LONGTEXT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inquiries` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `inquiry_ref` VARCHAR(32) NOT NULL,
  `form_type` VARCHAR(64) NOT NULL DEFAULT 'general',
  `name` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(32) NOT NULL,
  `email` VARCHAR(255) NULL,
  `city` VARCHAR(128) NULL,
  `service` VARCHAR(255) NULL,
  `preferred_date` VARCHAR(64) NULL,
  `message` TEXT NULL,
  `status` ENUM('new', 'contacted', 'scheduled', 'closed') NOT NULL DEFAULT 'new',
  `admin_notes` TEXT NULL,
  `payload_json` JSON NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_inquiries_ref` (`inquiry_ref`),
  KEY `idx_inquiries_status_created` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(100) NOT NULL,
  `email` VARCHAR(255) NOT NULL DEFAULT '',
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'editor') NOT NULL DEFAULT 'admin',
  `last_login_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_admin_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `faqs` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `page_slug` VARCHAR(255) NOT NULL DEFAULT 'index',
  `question` VARCHAR(512) NOT NULL,
  `answer` TEXT NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_faqs_slug_active_order` (`page_slug`, `is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
