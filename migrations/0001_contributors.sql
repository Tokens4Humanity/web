CREATE TABLE IF NOT EXISTS homepage (
  id INTEGER PRIMARY KEY CHECK(id=1),
  checked_at TEXT,
  snapshot TEXT,
  last_attempt INTEGER DEFAULT 0,
  last_error TEXT
);
INSERT OR IGNORE INTO homepage(id) VALUES (1);
CREATE TABLE IF NOT EXISTS credit_preferences (
  github_id INTEGER PRIMARY KEY, hidden INTEGER DEFAULT 0, display_name TEXT
);
CREATE TABLE IF NOT EXISTS summaries (sha TEXT PRIMARY KEY, sentence TEXT NOT NULL);
INSERT OR IGNORE INTO summaries VALUES
('080f4785f004798ed0a8dfe66ba8ffe057c4ec58','Made the logbook viewer work offline and described a possible unloading site.'),
('ce1f3256005cab75736538c5848080579b0ab159','Added charts showing how local alerts and events change over 24 hours.'),
('8236480eec2c7ad51c55d34b0931878f7e1b7af7','Added credit for a study of sound and ramps as ways to move heavy stones.'),
('109b6e389edcab7c88f6c71f15b83e98eaa7f4a1','Simplified the model that tests how bedrock could shorten pyramid construction.');
