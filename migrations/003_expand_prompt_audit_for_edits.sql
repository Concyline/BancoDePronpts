CREATE TABLE IF NOT EXISTS prompt_audit_next (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'soft_delete', 'restore', 'permanent_delete')),
  actor TEXT NOT NULL CHECK (actor IN ('public', 'admin', 'system')),
  created_at INTEGER NOT NULL,
  details TEXT NOT NULL DEFAULT '{}'
);

INSERT OR IGNORE INTO prompt_audit_next (id, prompt_id, action, actor, created_at, details)
SELECT id, prompt_id, action, actor, created_at, details
FROM prompt_audit;

DROP TABLE prompt_audit;
ALTER TABLE prompt_audit_next RENAME TO prompt_audit;

CREATE INDEX IF NOT EXISTS idx_prompt_audit_prompt
  ON prompt_audit (prompt_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prompt_audit_created
  ON prompt_audit (created_at DESC);
