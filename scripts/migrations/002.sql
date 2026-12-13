ALTER TABLE sessions ADD COLUMN chat INTEGER NOT NULL DEFAULT 0 CHECK(chat IN (0,1));
ALTER TABLE matches ADD COLUMN settings_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(settings_json));
ALTER TABLE matches ADD COLUMN format_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE matches ADD COLUMN result_json TEXT NOT NULL DEFAULT '{"status":"active"}' CHECK(json_valid(result_json));
UPDATE matches SET result_json='{"status":"interrupted"}' WHERE closed_at IS NOT NULL;
ALTER TABLE requests ADD COLUMN actor TEXT NOT NULL DEFAULT 'public';
ALTER TABLE actions ADD COLUMN actor TEXT NOT NULL DEFAULT 'public';
ALTER TABLE actions ADD COLUMN events_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(events_json));
UPDATE actions SET events_json='[{"type":"increment"}]';
