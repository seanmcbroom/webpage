import { DatabaseSync } from "node:sqlite";

export type Database = DatabaseSync;

/**
 * Schema migrations, applied in order. `PRAGMA user_version` records how many have run.
 * Never edit a migration that has shipped; append a new one instead.
 */
const migrations: string[] = [
  `
  CREATE TABLE posts (
    slug         TEXT PRIMARY KEY,
    cover        TEXT,
    published_at TEXT,               -- YYYY-MM-DD; NULL = draft
    created_at   TEXT NOT NULL,      -- ISO timestamp
    updated_at   TEXT NOT NULL       -- ISO timestamp
  );

  CREATE TABLE post_translations (
    slug        TEXT NOT NULL REFERENCES posts(slug) ON DELETE CASCADE ON UPDATE CASCADE,
    locale      TEXT NOT NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    body        TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (slug, locale)
  );

  CREATE TABLE meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  `
  -- Published but hidden from the public
  ALTER TABLE posts ADD COLUMN private INTEGER NOT NULL DEFAULT 0;
  `,
];

/** Open (or create) the database and bring its schema up to date. Use ":memory:" in tests. */
export function openDatabase(file: string): Database {
  const db = new DatabaseSync(file);

  db.exec("PRAGMA foreign_keys = ON");

  if (file !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL");
  }

  const { user_version: version } = db.prepare("PRAGMA user_version").get() as {
    user_version: number;
  };

  for (let i = version; i < migrations.length; i++) {
    transaction(db, () => {
      db.exec(migrations[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    });
  }

  return db;
}

let savepointCounter = 0;

/**
 * Run `fn` in a transaction, rolling back if it throws. Uses savepoints, so calls can
 * nest (an outer call commits or rolls back everything).
 */
export function transaction<T>(db: Database, fn: () => T): T {
  const name = `sp_${++savepointCounter}`;

  db.exec(`SAVEPOINT ${name}`);

  try {
    const result = fn();

    db.exec(`RELEASE ${name}`);

    return result;
  } catch (error) {
    db.exec(`ROLLBACK TO ${name}`);
    db.exec(`RELEASE ${name}`);
    throw error;
  }
}

export function getMeta(db: Database, key: string): string | undefined {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as
    { value: string } | undefined;

  return row?.value;
}

export function setMeta(db: Database, key: string, value: string): void {
  db.prepare(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(key, value);
}
