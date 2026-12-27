ALTER TABLE sessions RENAME COLUMN opponent TO previous_opponent;
ALTER TABLE sessions ADD COLUMN opponent TEXT NOT NULL DEFAULT 'agent' CHECK(opponent IN ('agent','bot','solo'));
UPDATE sessions SET opponent=previous_opponent;
ALTER TABLE sessions DROP COLUMN previous_opponent;
