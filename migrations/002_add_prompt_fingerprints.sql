CREATE TABLE IF NOT EXISTS prompt_fingerprints (
  prompt_id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL UNIQUE,
  FOREIGN KEY (prompt_id) REFERENCES prompts (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_prompt_fingerprints_hash
  ON prompt_fingerprints (fingerprint);
