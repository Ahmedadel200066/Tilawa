-- Tilawa local database. The Quran text is stored verbatim; text_search is a normalised
-- copy used only by the search index.

PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS surahs (
  n            INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  name_latin   TEXT NOT NULL,
  name_english TEXT NOT NULL,
  type         TEXT NOT NULL,
  ayah_count   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ayahs (
  surah       INTEGER NOT NULL,
  ayah        INTEGER NOT NULL,
  text        TEXT NOT NULL,        -- verbatim Uthmani
  text_search TEXT NOT NULL,        -- normalised, search only
  text_skeleton TEXT NOT NULL,      -- normalised with long vowels dropped (rasm fallback)
  PRIMARY KEY (surah, ayah)
);

CREATE VIRTUAL TABLE IF NOT EXISTS ayahs_fts USING fts5 (
  text_search,
  text_skeleton,
  surah UNINDEXED,
  ayah  UNINDEXED
);

-- user state
CREATE TABLE IF NOT EXISTS bookmarks (
  id         INTEGER PRIMARY KEY,
  surah      INTEGER NOT NULL,
  ayah       INTEGER NOT NULL,
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS last_position (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  surah      INTEGER NOT NULL,
  ayah       INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS downloads (
  reciter TEXT NOT NULL,
  surah   INTEGER NOT NULL,
  state   TEXT NOT NULL,             -- none | queued | done | failed
  bytes   INTEGER,
  sha256  TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (reciter, surah)
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_surah ON bookmarks (surah, ayah);
