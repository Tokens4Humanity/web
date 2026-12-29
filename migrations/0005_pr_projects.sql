-- Derive project associations exclusively from merged PR history.
DROP VIEW community_directory;
ALTER TABLE community_members DROP COLUMN interests;

CREATE VIEW community_directory AS
SELECT m.github_id,m.login,m.email,m.spotlight,m.subscribed_at,
       json_extract(p.value,'$.name') AS display_name,
       json_extract(p.value,'$.history.first') AS first_merged_at,
       json_extract(p.value,'$.date') AS latest_merged_at,
       json_extract(p.value,'$.history.count') AS merged_prs,
       json_extract(p.value,'$.history.projects') AS projects
FROM community_members m
LEFT JOIN json_each((SELECT snapshot FROM homepage WHERE id=1),'$.contributors') p
ON json_extract(p.value,'$.id')=m.github_id;
