ALTER TABLE sessions ADD COLUMN opponent TEXT NOT NULL DEFAULT 'agent'
  CHECK(opponent IN ('agent','bot'));
