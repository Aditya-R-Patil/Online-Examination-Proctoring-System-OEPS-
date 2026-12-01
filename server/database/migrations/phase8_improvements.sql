-- Phase 8 Improvements Migration
-- Safe, backward-compatible additions for soft-deletion and archiving

USE `oeps_db`;

-- 1. Allow 'deleted' in users.status for safe teacher deactivation/soft-delete
ALTER TABLE `users`
  MODIFY COLUMN `status` ENUM('pending', 'active', 'suspended', 'deleted') NOT NULL DEFAULT 'pending';

-- 2. Allow 'archived' and 'deleted' in exams.status for safe exam removal without deleting historical academic records
ALTER TABLE `exams`
  MODIFY COLUMN `status` ENUM('draft', 'scheduled', 'active', 'completed', 'archived', 'deleted') NOT NULL DEFAULT 'draft';
