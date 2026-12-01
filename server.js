const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Referer': 'https://reelfren.net/',
  'Origin': 'https://reelfren.net',
  'Sec-Ch-Ua': '"Chromium";v="126", "Google Chrome";v="126", "Not-A.Brand";v="99"',
  'Sec-Ch-Ua-Mobile': '?0',
  'Sec-Ch-Ua-Platform': '"Windows"',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-origin'
};

// Try direct fetch, then fall back to relays if Cloudflare returns 403
async function smartFetch(targetUrl, expectJson = true) {
  const attempts = [
    { url: targetUrl, headers: HEADERS },
    { url: `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`, headers: { 'User-Agent': HEADERS['User-Agent'] } },
    { url: `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`, headers: { 'User-Agent': HEADERS['User-Agent'] } }
  ];

  let lastErr = 'Unknown error';
  for (const attempt of attempts) {
    try {
      const res = await fetch(attempt.url, { headers: attempt.headers });
      if (!res.ok) {
        lastErr = `HTTP ${res.status} via ${new URL(attempt.url).hostname}`;
        continue;
      }
      return expectJson ? await res.json() : await res.text();
    } catch (e) {
      lastErr = e.message;
    }
  }
  throw new Error(lastErr);
}

// 1. Proxy Home Feed API
app.get('/api/home', async (req, res) => {
  try {
    const lang = req.query.lang || 'en';
    const offset = req.query.offset || 0;
    const url = `https://reelfren.net/api/home?lang=${encodeURIComponent(lang)}&offset=${encodeURIComponent(offset)}&cv=new-feeds-v8&fast=1`;

    const data = await smartFetch(url, true);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load home feed', details: err.message });
  }
});

// 2. Fetch Drama Details & Episode List
app.get('/api/drama/:provider/:slug', async (req, res) => {
  try {
    const { provider, slug } = req.params;
    const lang = req.query.lang || 'en';
    const ep = req.query.ep || '1';
    const url = `https://reelfren.net/watch/${encodeURIComponent(provider)}/${encodeURIComponent(slug)}?ep=${encodeURIComponent(ep)}&lang=${encodeURIComponent(lang)}`;

    const html = await smartFetch(url, false);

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
