const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'images.db'));

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Create tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS search_history (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL UNIQUE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS images (
    id TEXT PRIMARY KEY,
    search_id TEXT NOT NULL,
    image_url TEXT NOT NULL UNIQUE,
    width INTEGER,
    height INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (search_id) REFERENCES search_history(id)
  );

  CREATE INDEX IF NOT EXISTS idx_search_id ON images(search_id);
`);

module.exports = db;
