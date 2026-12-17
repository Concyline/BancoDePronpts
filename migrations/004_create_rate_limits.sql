-- Contadores de rate limit por janela fixa. A chave combina a ação e o hash SHA-256 do IP;
-- o IP em texto puro nunca é gravado.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window
  ON rate_limits (window_start);
