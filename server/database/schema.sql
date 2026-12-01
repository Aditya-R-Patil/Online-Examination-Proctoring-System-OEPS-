-- ========================================================
-- Online Examination & Proctoring System (OEPS) Database Schema
-- Strict Relational Schema with Foreign Keys and Indexes
-- ========================================================

CREATE DATABASE IF NOT EXISTS `oeps_db` 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

USE `oeps_db`;

-- 1. Users Table
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('admin', 'teacher', 'student') NOT NULL,
  `status` ENUM('pending', 'active', 'suspended') NOT NULL DEFAULT 'pending',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_users_role` (`role`),
  INDEX `idx_users_status` (`status`)
) ENGINE=InnoDB;

-- 2. Student Verifications (Protected College ID Review)
CREATE TABLE IF NOT EXISTS `student_verifications` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `student_id` INT NOT NULL UNIQUE,
  `id_card_filename` VARCHAR(255) NOT NULL,
  `id_card_mime` VARCHAR(50) NOT NULL,
  `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `rejection_reason` TEXT DEFAULT NULL,
  `reviewed_by` INT DEFAULT NULL,
  `reviewed_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  INDEX `idx_verif_status` (`status`)
) ENGINE=InnoDB;

-- 3. Exams Table
CREATE TABLE IF NOT EXISTS `exams` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `teacher_id` INT NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `subject` VARCHAR(100) NOT NULL,
  `start_time` DATETIME NOT NULL,
  `end_time` DATETIME NOT NULL,
  `duration_minutes` INT NOT NULL,
  `total_marks` DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  `passing_marks` DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  `randomize_questions` BOOLEAN NOT NULL DEFAULT FALSE,
  `negative_marking` BOOLEAN NOT NULL DEFAULT FALSE,
  `allowed_languages` JSON NOT NULL, -- e.g. ["python", "java", "cpp"]
  `status` ENUM('draft', 'scheduled', 'active', 'completed') NOT NULL DEFAULT 'draft',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`teacher_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  INDEX `idx_exam_schedule` (`start_time`, `end_time`),
  INDEX `idx_exam_status` (`status`)
) ENGINE=InnoDB;

-- 4. Exam Assignments (Which students are eligible for this exam)
CREATE TABLE IF NOT EXISTS `exam_assignments` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `exam_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `assigned_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_exam_student` (`exam_id`, `student_id`),
  FOREIGN KEY (`exam_id`) REFERENCES `exams`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 5. Questions Table (MCQ or Coding)
CREATE TABLE IF NOT EXISTS `questions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `exam_id` INT NOT NULL,
  `type` ENUM('mcq', 'coding') NOT NULL,
  `question_text` TEXT NOT NULL,
  `marks` DECIMAL(5, 2) NOT NULL DEFAULT 1.00,
  `negative_marks` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  `order_index` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`exam_id`) REFERENCES `exams`(`id`) ON DELETE CASCADE,
  INDEX `idx_questions_exam` (`exam_id`, `type`)
) ENGINE=InnoDB;

-- 6. MCQ Options
CREATE TABLE IF NOT EXISTS `mcq_options` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `question_id` INT NOT NULL,
  `option_text` TEXT NOT NULL,
  `is_correct` BOOLEAN NOT NULL DEFAULT FALSE,
  `order_index` INT NOT NULL DEFAULT 0,
  FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 7. Coding Problems
CREATE TABLE IF NOT EXISTS `coding_problems` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `question_id` INT NOT NULL UNIQUE,
  `problem_statement` TEXT NOT NULL,
  `constraints` TEXT DEFAULT NULL,
  `sample_input` TEXT DEFAULT NULL,
  `sample_output` TEXT DEFAULT NULL,
  `time_limit_ms` INT NOT NULL DEFAULT 3000,
  `memory_limit_mb` INT NOT NULL DEFAULT 256,
  FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Coding Test Cases (Private: Hidden test cases never exposed to students)
CREATE TABLE IF NOT EXISTS `coding_test_cases` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `coding_problem_id` INT NOT NULL,
  `input_data` MEDIUMTEXT NOT NULL,
  `expected_output` MEDIUMTEXT NOT NULL,
  `is_hidden` BOOLEAN NOT NULL DEFAULT TRUE,
  `order_index` INT NOT NULL DEFAULT 0,
  FOREIGN KEY (`coding_problem_id`) REFERENCES `coding_problems`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 9. Exam Attempts
CREATE TABLE IF NOT EXISTS `exam_attempts` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `exam_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `started_at` DATETIME NOT NULL,
  `submitted_at` DATETIME DEFAULT NULL,
  `auto_submitted` BOOLEAN NOT NULL DEFAULT FALSE,
  `status` ENUM('in_progress', 'submitted', 'evaluated') NOT NULL DEFAULT 'in_progress',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_attempt` (`exam_id`, `student_id`),
  FOREIGN KEY (`exam_id`) REFERENCES `exams`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  INDEX `idx_attempt_status` (`status`)
) ENGINE=InnoDB;

-- 10. Student Answers (Auto-saved drafts and MCQ choices)
CREATE TABLE IF NOT EXISTS `student_answers` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `attempt_id` INT NOT NULL,
  `question_id` INT NOT NULL,
  `selected_option_id` INT DEFAULT NULL,
  `code_content` MEDIUMTEXT DEFAULT NULL,
  `is_marked_for_review` BOOLEAN NOT NULL DEFAULT FALSE,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_answer` (`attempt_id`, `question_id`),
  FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`selected_option_id`) REFERENCES `mcq_options`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 11. Coding Submissions (Evaluation history)
CREATE TABLE IF NOT EXISTS `coding_submissions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `attempt_id` INT NOT NULL,
  `question_id` INT NOT NULL,
  `language` ENUM('python', 'java', 'cpp') NOT NULL,
  `source_code` MEDIUMTEXT NOT NULL,
  `status` ENUM('passed', 'failed', 'runtime_error', 'time_limit_exceeded', 'compilation_error') NOT NULL,
  `score` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  `submitted_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 12. Coding Test Case Results
CREATE TABLE IF NOT EXISTS `coding_test_case_results` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `submission_id` INT NOT NULL,
  `test_case_id` INT NOT NULL,
  `status` ENUM('passed', 'failed', 'runtime_error', 'time_limit_exceeded') NOT NULL,
  `actual_output` MEDIUMTEXT DEFAULT NULL,
  `execution_time_ms` INT DEFAULT NULL,
  `memory_used_kb` INT DEFAULT NULL,
  FOREIGN KEY (`submission_id`) REFERENCES `coding_submissions`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`test_case_id`) REFERENCES `coding_test_cases`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 13. Exam Results (Final Calculated Outcomes)
CREATE TABLE IF NOT EXISTS `exam_results` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `attempt_id` INT NOT NULL UNIQUE,
  `student_id` INT NOT NULL,
  `exam_id` INT NOT NULL,
  `mcq_marks` DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  `coding_marks` DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  `total_obtained` DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  `percentage` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  `grade` VARCHAR(10) DEFAULT NULL,
  `passed` BOOLEAN NOT NULL DEFAULT FALSE,
  `calculated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`exam_id`) REFERENCES `exams`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 14. Proctoring Logs (Evidence & Infraction Telemetry)
CREATE TABLE IF NOT EXISTS `proctoring_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `attempt_id` INT NOT NULL,
  `student_id` INT NOT NULL,
  `event_type` ENUM('tab_switch', 'focus_loss', 'fullscreen_exit', 'camera_off', 'connection_loss') NOT NULL,
  `event_metadata` JSON DEFAULT NULL,
  `timestamp` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`attempt_id`) REFERENCES `exam_attempts`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`student_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  INDEX `idx_proctoring_attempt` (`attempt_id`, `event_type`)
) ENGINE=InnoDB;
