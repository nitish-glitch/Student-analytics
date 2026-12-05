-- Migration 005: Personalized Career Roadmap tables
-- Safe additive migration: preserves all existing tables and rows.

CREATE TABLE IF NOT EXISTS career_roadmaps (
    id INT NOT NULL AUTO_INCREMENT,
    user_id INT NOT NULL,
    target_role VARCHAR(120) NOT NULL,
    career_goal VARCHAR(300) NOT NULL,
    interests_json TEXT NOT NULL,
    existing_skills_json TEXT NOT NULL,
    skill_gaps_json TEXT NOT NULL,
    roadmap_summary TEXT NOT NULL,
    stages_json LONGTEXT NOT NULL,
    ai_used TINYINT(1) NOT NULL DEFAULT 0,
    ai_status_note VARCHAR(500) NOT NULL,
    provider VARCHAR(32) NULL,
    model VARCHAR(100) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY ix_career_roadmaps_user_created (user_id, created_at),
    CONSTRAINT fk_career_roadmaps_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS roadmap_milestones (
    id INT NOT NULL AUTO_INCREMENT,
    roadmap_id INT NOT NULL,
    stage VARCHAR(24) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    milestone_type VARCHAR(32) NOT NULL DEFAULT 'skill',
    is_completed TINYINT(1) NOT NULL DEFAULT 0,
    completed_at DATETIME NULL,
    milestone_order INT NOT NULL,
    PRIMARY KEY (id),
    KEY ix_roadmap_milestones_roadmap_order (roadmap_id, milestone_order),
    CONSTRAINT fk_roadmap_milestones_roadmap FOREIGN KEY (roadmap_id) REFERENCES career_roadmaps (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
