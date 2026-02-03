const express = require('express');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const db = require('./db');
const { scrapeImages } = require('./scraper');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, '.')));
app.use(express.json());

// API: Get all searched URLs
app.get('/api/urls', (req, res) => {
  try {
    const urls = db.prepare(`
      SELECT id, url, created_at, 
             (SELECT COUNT(*) FROM images WHERE search_id = search_history.id) as image_count
      FROM search_history
      ORDER BY created_at DESC
      LIMIT 100
    `).all();

    res.json(urls);
  } catch (error) {
    console.error('Error fetching URLs:', error);
    res.status(500).json({ error: error.message });
  }
});

// API: Get images for a specific search
app.get('/api/urls/:id/images', (req, res) => {
  try {
    const { id } = req.params;
    const images = db.prepare(`
      SELECT id, image_url, width, height, created_at
      FROM images
      WHERE search_id = ?
      ORDER BY created_at DESC
    `).all(id);

    res.json(images);
  } catch (error) {
    console.error('Error fetching images:', error);
    res.status(500).json({ error: error.message });
  }
});

// API: Search and scrape images from URL
app.post('/api/search', async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    // Validate URL
    try {
      new URL(url);
    } catch {
      return res.status(400).json({ error: 'Invalid URL' });
    }

    // Check if URL already exists
    let search = db.prepare('SELECT id FROM search_history WHERE url = ?').get(url);

    if (search) {
      // URL already searched, return existing record
      const images = db.prepare(`
        SELECT COUNT(*) as count FROM images WHERE search_id = ?
      `).get(search.id);

      return res.json({
        id: search.id,
        url,
        isNew: false,
        imageCount: images.count
      });
    }

    // New URL - scrape images
    const searchId = uuidv4();
    const images = await scrapeImages(url);

    // Start transaction
    const insert = db.transaction(() => {
      db.prepare('INSERT INTO search_history (id, url) VALUES (?, ?)').run(searchId, url);

      for (const img of images) {
        try {
          db.prepare(`
            INSERT INTO images (id, search_id, image_url, width, height)
            VALUES (?, ?, ?, ?, ?)
          `).run(uuidv4(), searchId, img.url, img.width, img.height);
        } catch (e) {
          // Ignore duplicates
        }
      }
    });

    insert();

    res.json({
      id: searchId,
      url,
      isNew: true,
      imageCount: images.length
    });
  } catch (error) {
    console.error('Error during search:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Server is running on http://localhost:${PORT}`);
});
