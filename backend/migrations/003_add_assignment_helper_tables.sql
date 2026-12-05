-- Migration 003: AI Assignment Helper table
-- Safe additive migration: preserves all existing tables and rows.

CREATE TABLE IF NOT EXISTS assignments (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    subject_id INT NULL,
    title VARCHAR(180) NOT NULL,
    question_text LONGTEXT NOT NULL,
    code_or_context LONGTEXT NULL,
    code_language VARCHAR(40) NULL,
    assignment_type VARCHAR(32) NOT NULL DEFAULT 'conceptual',
    answer_length VARCHAR(20) NOT NULL DEFAULT 'medium',
    solution_json LONGTEXT NOT NULL,
    ai_used TINYINT(1) NOT NULL DEFAULT 0,
    ai_status_note VARCHAR(500) NOT NULL,
    provider VARCHAR(32) NULL,
    model VARCHAR(100) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_assignments_user_created (user_id, created_at),
    KEY ix_assignments_user_subject_type (user_id, subject_id, assignment_type),
    CONSTRAINT fk_assignments_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_assignments_subject FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
