-- Only an explicit signup after GitHub sign-in can create a membership.
-- No imports from Git history, PRs or the public credit snapshot.
CREATE TABLE community_members (
  github_id INTEGER PRIMARY KEY,
  login TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  interests TEXT NOT NULL CHECK(json_valid(interests)),
  spotlight INTEGER NOT NULL CHECK(spotlight IN (0,1)),
  consent_version TEXT NOT NULL,
  subscribed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  unsubscribe_key TEXT UNIQUE NOT NULL
);
