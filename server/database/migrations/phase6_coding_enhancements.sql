-- Phase 6: Coding Enhancements Migration
-- Safe, backward-compatible additions for coding questions and submission metrics

ALTER TABLE `coding_problems`
  ADD COLUMN IF NOT EXISTS `allowed_languages` JSON DEFAULT NULL AFTER `memory_limit_mb`;

ALTER TABLE `coding_submissions`
  ADD COLUMN IF NOT EXISTS `error_message` TEXT DEFAULT NULL AFTER `score`,
  ADD COLUMN IF NOT EXISTS `test_cases_passed` INT NOT NULL DEFAULT 0 AFTER `error_message`,
  ADD COLUMN IF NOT EXISTS `test_cases_total` INT NOT NULL DEFAULT 0 AFTER `test_cases_passed`,
  ADD COLUMN IF NOT EXISTS `execution_time_ms` INT DEFAULT NULL AFTER `test_cases_total`;
