-- Migration 004: AI Quiz Generator tables
-- Safe additive migration: preserves all existing tables and rows.

CREATE TABLE IF NOT EXISTS quizzes (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    subject_id INT NULL,
    document_id INT NULL,
    title VARCHAR(180) NOT NULL,
    source_type VARCHAR(24) NOT NULL DEFAULT 'subject',
    question_type VARCHAR(24) NOT NULL DEFAULT 'mixed',
    difficulty VARCHAR(20) NOT NULL DEFAULT 'medium',
    question_count INT NOT NULL,
    time_limit_minutes INT NULL,
    ai_used TINYINT(1) NOT NULL DEFAULT 0,
    ai_status_note VARCHAR(500) NOT NULL,
    provider VARCHAR(32) NULL,
    model VARCHAR(100) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_quizzes_user_created (user_id, created_at),
    KEY ix_quizzes_user_subject (user_id, subject_id),
    CONSTRAINT fk_quizzes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_quizzes_subject FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE SET NULL,
    CONSTRAINT fk_quizzes_document FOREIGN KEY (document_id) REFERENCES documents (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS quiz_questions (
    id INT NOT NULL AUTO_INCREMENT,
    quiz_id INT NOT NULL,
    question_order INT NOT NULL,
    question_type VARCHAR(20) NOT NULL,
    question_text LONGTEXT NOT NULL,
    options_json TEXT NOT NULL,
    correct_answer VARCHAR(500) NOT NULL,
    explanation TEXT NOT NULL,
    topic_tag VARCHAR(100) NULL,
    PRIMARY KEY (id),
    KEY ix_quiz_questions_quiz_order (quiz_id, question_order),
    CONSTRAINT fk_quiz_questions_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS quiz_attempts (
    id INT NOT NULL AUTO_INCREMENT,
    quiz_id INT NOT NULL,
    user_id INT NOT NULL,
    total_questions INT NOT NULL,
    correct_count INT NOT NULL,
    score_percent FLOAT NOT NULL,
    time_taken_seconds INT NULL,
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_quiz_attempts_user_submitted (user_id, submitted_at),
    KEY ix_quiz_attempts_quiz_user (quiz_id, user_id),
    CONSTRAINT fk_quiz_attempts_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes (id) ON DELETE CASCADE,
    CONSTRAINT fk_quiz_attempts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS quiz_attempt_answers (
    id INT NOT NULL AUTO_INCREMENT,
    attempt_id INT NOT NULL,
    question_id INT NOT NULL,
    selected_answer VARCHAR(500) NULL,
    is_correct TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY ix_quiz_attempt_answers_attempt (attempt_id),
    CONSTRAINT fk_attempt_answers_attempt FOREIGN KEY (attempt_id) REFERENCES quiz_attempts (id) ON DELETE CASCADE,
    CONSTRAINT fk_attempt_answers_question FOREIGN KEY (question_id) REFERENCES quiz_questions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
