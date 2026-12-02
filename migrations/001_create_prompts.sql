PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  category TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_prompts_active_created
  ON prompts (deleted_at, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_prompts_category
  ON prompts (category, deleted_at);

CREATE TABLE IF NOT EXISTS prompt_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'soft_delete', 'restore', 'permanent_delete')),
  actor TEXT NOT NULL CHECK (actor IN ('public', 'admin')),
  created_at INTEGER NOT NULL,
  details TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_prompt_audit_prompt
  ON prompt_audit (prompt_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prompt_audit_created
  ON prompt_audit (created_at DESC);
