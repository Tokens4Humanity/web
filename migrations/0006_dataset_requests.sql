-- Kept outside the membership directory and the public contributor feed.
CREATE TABLE dataset_requests (
  dataset TEXT NOT NULL,
  github_id INTEGER NOT NULL,
  request_id TEXT NOT NULL UNIQUE,
  login TEXT NOT NULL,
  email TEXT NOT NULL,
  hf_username TEXT NOT NULL,
  purpose TEXT NOT NULL,
  terms_version TEXT NOT NULL,
  contributed INTEGER NOT NULL CHECK(contributed IN (0,1)),
  requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','granting','approved','declined','revoked')),
  reviewer_id INTEGER,
  reviewed_at TEXT,
  PRIMARY KEY(dataset,github_id)
);

-- Restricted to maintainers. Compare the submission snapshot with the latest project scan.
CREATE VIEW dataset_review AS
SELECT r.*,json_extract(p.value,'$.history.count') AS merged_prs,
       json_extract(p.value,'$.history.projects') AS projects,
       json_extract(p.value,'$.repo') AS latest_repo,
       json_extract(p.value,'$.pr') AS latest_pr
FROM dataset_requests r
LEFT JOIN json_each((SELECT snapshot FROM homepage WHERE id=1),'$.contributors') p
ON json_extract(p.value,'$.id')=r.github_id;
