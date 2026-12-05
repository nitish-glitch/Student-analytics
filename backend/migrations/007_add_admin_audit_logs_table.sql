-- Migration 007: Admin Audit Logs table
-- Safe additive migration: preserves all existing tables and rows.

CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id INT NOT NULL AUTO_INCREMENT,
    actor_user_id INT NOT NULL,
    action VARCHAR(64) NOT NULL,
    target_type VARCHAR(32) NOT NULL,
    target_id INT NULL,
    summary VARCHAR(300) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_admin_audit_logs_created (created_at),
    KEY ix_admin_audit_logs_actor (actor_user_id),
    CONSTRAINT fk_admin_audit_logs_actor FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
