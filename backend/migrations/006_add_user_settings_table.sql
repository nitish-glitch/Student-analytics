-- Migration 006: User Settings & Preferences table
-- Safe additive migration: preserves all existing tables and rows.

CREATE TABLE IF NOT EXISTS user_preferences (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    email_notifications TINYINT(1) NOT NULL DEFAULT 1,
    study_reminders TINYINT(1) NOT NULL DEFAULT 1,
    ai_default_consent TINYINT(1) NOT NULL DEFAULT 0,
    preferred_ai_tone VARCHAR(32) NOT NULL DEFAULT 'balanced',
    privacy_show_activity TINYINT(1) NOT NULL DEFAULT 1,
    compact_dashboard TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_user_preferences_user (user_id),
    CONSTRAINT fk_user_preferences_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
