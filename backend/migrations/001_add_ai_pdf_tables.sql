-- Migration 001: Persistent AI PDF Assistant tables
-- Safe additive migration: does not alter or drop existing users, subjects, or documents tables.

CREATE TABLE IF NOT EXISTS document_ai_outputs (
    id INT NOT NULL AUTO_INCREMENT,
    document_id INT NOT NULL,
    user_id INT NOT NULL,
    output_type VARCHAR(32) NOT NULL,
    options_json TEXT NOT NULL,
    content_json LONGTEXT NOT NULL,
    cited_pages_json TEXT NULL,
    provider VARCHAR(32) NOT NULL,
    model VARCHAR(100) NOT NULL,
    version INT NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_doc_ai_outputs_doc_type_created (document_id, output_type, created_at),
    KEY ix_doc_ai_outputs_user_id (user_id),
    CONSTRAINT fk_ai_outputs_document FOREIGN KEY (document_id) REFERENCES documents (id) ON DELETE CASCADE,
    CONSTRAINT fk_ai_outputs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS document_chat_sessions (
    id INT NOT NULL AUTO_INCREMENT,
    document_id INT NOT NULL,
    user_id INT NOT NULL,
    title VARCHAR(150) NOT NULL DEFAULT 'New Conversation',
    provider VARCHAR(32) NOT NULL,
    model VARCHAR(100) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_doc_chat_sessions_doc_user (document_id, user_id, updated_at),
    CONSTRAINT fk_chat_sessions_document FOREIGN KEY (document_id) REFERENCES documents (id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS document_chat_messages (
    id INT NOT NULL AUTO_INCREMENT,
    session_id INT NOT NULL,
    role VARCHAR(20) NOT NULL,
    content LONGTEXT NOT NULL,
    cited_pages_json TEXT NULL,
    is_grounded TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_doc_chat_messages_session_created (session_id, created_at, id),
    CONSTRAINT fk_chat_messages_session FOREIGN KEY (session_id) REFERENCES document_chat_sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
