-- Migration 002: Previous Year Question Paper Analysis tables
-- Safe additive migration: preserves all existing tables and rows.

CREATE TABLE IF NOT EXISTS previous_year_papers (
    id INT NOT NULL AUTO_INCREMENT,
    subject_id INT NOT NULL,
    user_id INT NOT NULL,
    exam_title VARCHAR(150) NOT NULL,
    exam_year INT NOT NULL,
    semester_label VARCHAR(50) NOT NULL,
    total_marks INT NULL,
    original_filename VARCHAR(255) NOT NULL,
    stored_filename VARCHAR(255) NOT NULL,
    file_size INT NOT NULL,
    page_count INT NULL,
    extracted_text LONGTEXT NULL,
    extraction_status VARCHAR(20) NOT NULL DEFAULT 'pending',
    extraction_error VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_pyq_papers_stored_filename (stored_filename),
    KEY ix_pyq_papers_user_subject_year (user_id, subject_id, exam_year),
    KEY ix_pyq_papers_status (extraction_status),
    CONSTRAINT fk_pyq_papers_subject FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT,
    CONSTRAINT fk_pyq_papers_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pyq_analysis_results (
    id INT NOT NULL AUTO_INCREMENT,
    subject_id INT NOT NULL,
    user_id INT NOT NULL,
    analysis_title VARCHAR(200) NOT NULL,
    source_paper_ids_json TEXT NOT NULL,
    source_papers_json LONGTEXT NOT NULL,
    analysis_mode VARCHAR(32) NOT NULL DEFAULT 'deterministic',
    extracted_questions_json LONGTEXT NOT NULL,
    repeated_questions_json LONGTEXT NOT NULL,
    similar_questions_json LONGTEXT NOT NULL,
    topic_frequency_json LONGTEXT NOT NULL,
    unit_distribution_json LONGTEXT NOT NULL,
    marks_distribution_json LONGTEXT NOT NULL,
    recommendations_json LONGTEXT NOT NULL,
    ai_used TINYINT(1) NOT NULL DEFAULT 0,
    provider VARCHAR(32) NULL,
    model VARCHAR(100) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_pyq_analysis_subject_user_created (subject_id, user_id, created_at),
    CONSTRAINT fk_pyq_analysis_subject FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE CASCADE,
    CONSTRAINT fk_pyq_analysis_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
