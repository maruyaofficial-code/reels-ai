const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Referer': 'https://reelfren.net/',
  'Origin': 'https://reelfren.net'
};

// 1. Proxy Home Feed API
app.get('/api/home', async (req, res) => {
  try {
    const lang = req.query.lang || 'en';
    const offset = req.query.offset || 0;
    const url = `https://reelfren.net/api/home?lang=${encodeURIComponent(lang)}&offset=${encodeURIComponent(offset)}&cv=new-feeds-v8&fast=1`;

    const response = await fetch(url, { headers: HEADERS });
    if (!response.ok) throw new Error(`Upstream HTTP ${response.status}`);
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load home feed', details: err.message });
  }
});

// 2. Fetch Drama Details & Episode List from Watch/Drama Page
app.get('/api/drama/:provider/:slug', async (req, res) => {
  try {
    const { provider, slug } = req.params;
    const lang = req.query.lang || 'en';
    const ep = req.query.ep || '1';
    const url = `https://reelfren.net/watch/${encodeURIComponent(provider)}/${encodeURIComponent(slug)}?ep=${encodeURIComponent(ep)}&lang=${encodeURIComponent(lang)}`;

    const response = await fetch(url, { headers: HEADERS });
    if (!response.ok) throw new Error(`Upstream HTTP ${response.status}`);
    const html = await response.text();

    // Extract embedded Next.js flight JSON ("detail":{...})
    const match = html.match(/\\"detail\\":(\{.*?\\"videos\\":\[.*?\]\})/);
    if (match && match[1]) {
      const unescaped = match[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      const detail = JSON.parse(unescaped);
      return res.json({ detail, watchUrl: url });
    }

    res.status(404).json({ error: 'Drama metadata not found in page', watchUrl: url });
  } catch (err) {
    res.status(500).json({ error: 'Failed to parse drama details', details: err.message });
  }
});

// 3. Fallback to SPA index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

module.exports = app;
