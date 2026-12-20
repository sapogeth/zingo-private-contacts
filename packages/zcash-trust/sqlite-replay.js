"use strict";

const { DatabaseSync } = require("node:sqlite");

// Use a caller-owned, protected local database. A single SQL statement
// compares and advances the floor across connections and processes.
function createSqliteReplayStore(filename) {
  if (typeof filename !== "string" || !filename || filename === ":memory:")
    throw new TypeError("Pass a persistent replay database path");
  const database = new DatabaseSync(filename);
  try {
    database.exec(`
      PRAGMA busy_timeout = 2500;
      CREATE TABLE IF NOT EXISTS replay_floor (
        scope TEXT PRIMARY KEY,
        sequence INTEGER NOT NULL CHECK(sequence > 0)
      ) STRICT;
    `);
    const consume = database.prepare(`
      INSERT INTO replay_floor (scope, sequence) VALUES (?, ?)
      ON CONFLICT (scope) DO UPDATE SET sequence = excluded.sequence
      WHERE excluded.sequence > replay_floor.sequence
    `);
    return {
      consume(scope, sequence) {
        if (typeof scope !== "string" || !scope || !Number.isSafeInteger(sequence) || sequence < 1) return false;
        return consume.run(scope, sequence).changes === 1;
      },
      close() {
        database.close();
      },
    };
  } catch (error) {
    database.close();
    throw error;
  }
}

module.exports = { createSqliteReplayStore };
