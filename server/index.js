require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');

const PORT = process.env.PORT || 3001;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY env vars.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '8mb' }));

function normalizeUsername(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > 40) return null;
  return trimmed;
}

app.get('/health', (req, res) => res.json({ ok: true }));

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function findOwnedItem(username, id, fields = '*') {
  return supabase
    .from('shopping_items')
    .select(fields)
    .eq('id', id)
    .eq('username', username)
    .single();
}

// Public image used by messenger link-preview crawlers.
app.get('/share/:username/:id/image', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).end();
  const { data, error } = await findOwnedItem(username, req.params.id, 'img');
  if (error || !data) return res.status(404).end();
  const source = data.img || '';
  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/.exec(source || '');
  if (!match) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400');
  res.type(match[1]).send(Buffer.from(match[2], 'base64'));
});

// Share page supplies Open Graph metadata, then sends people to the product popup.
app.get('/share/:username/:id', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).send('Invalid user');
  const { data: item, error } = await findOwnedItem(username, req.params.id, 'id,name,price,note,img');
  if (error || !item) return res.status(404).send('상품을 찾을 수 없습니다.');

  const targetUrl = `https://bangkok-shopping-list.vercel.app/list.html?user=${encodeURIComponent(username)}&item=${encodeURIComponent(item.id)}`;
  const shareUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
  const hasImage = Boolean(item.img);
  const imageUrl = `${req.protocol}://${req.get('host')}/share/${encodeURIComponent(username)}/${encodeURIComponent(item.id)}/image`;
  const description = [item.price, item.note].filter(Boolean).join(' · ').slice(0, 180) || '방콕 쇼핑리스트 상품';
  const imageMeta = hasImage ? `
    <meta property="og:image" content="${escapeHtml(imageUrl)}">
    <meta property="og:image:width" content="720">
    <meta property="og:image:height" content="984">
    <meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">';

  res.type('html').send(`<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
  <title>${escapeHtml(item.name)}</title>
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeHtml(item.name)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(shareUrl)}">${imageMeta}
  <meta name="twitter:title" content="${escapeHtml(item.name)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="viewport" content="width=device-width,initial-scale=1">
</head><body>
  <p><a href="${escapeHtml(targetUrl)}">방콕 쇼핑리스트에서 상품 보기</a></p>
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</body></html>`);
});

// list all usernames that have at least one item
app.get('/api/users', async (req, res) => {
  const { data, error } = await supabase
    .from('shopping_items')
    .select('username')
    .order('username', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  const usernames = [...new Set((data || []).map((row) => row.username))];
  res.json(usernames);
});

// User-facing profile data. The stable username remains the URL/data key.
app.get('/api/user-profiles', async (req, res) => {
  const { data, error } = await supabase
    .from('shopping_items')
    .select('username,store,name,note')
    .order('username', { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  const profiles = new Map();
  for (const row of data || []) {
    if (!profiles.has(row.username)) {
      profiles.set(row.username, {
        username: row.username,
        displayName: row.username,
        title: '🛍️ 방콕 쇼핑리스트',
      });
    }
    if (row.store !== '__settings__' || row.name !== '__ui_settings__' || !row.note) continue;
    try {
      const prefs = JSON.parse(row.note);
      const profile = profiles.get(row.username);
      if (typeof prefs.displayName === 'string' && prefs.displayName.trim()) profile.displayName = prefs.displayName.trim();
      if (typeof prefs.title === 'string' && prefs.title.trim()) profile.title = prefs.title.trim();
    } catch (_) {}
  }
  res.json([...profiles.values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'ko')));
});

// rename a user (moves all their items to the new username)
app.post('/api/users/:username/rename', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  const newUsername = normalizeUsername((req.body || {}).newUsername);
  if (!username) return res.status(400).json({ error: 'invalid username' });
  if (!newUsername) return res.status(400).json({ error: 'invalid newUsername' });
  if (newUsername === username) return res.json({ ok: true, username: newUsername });

  const { count, error: checkError } = await supabase
    .from('shopping_items')
    .select('id', { count: 'exact', head: true })
    .eq('username', newUsername);

  if (checkError) return res.status(500).json({ error: checkError.message });
  if (count && count > 0) {
    return res.status(409).json({ error: 'newUsername already in use' });
  }

  const { error } = await supabase
    .from('shopping_items')
    .update({ username: newUsername })
    .eq('username', username);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true, username: newUsername });
});

// Lightweight first-screen payload. Images are loaded separately and progressively.
app.get('/api/users/:username/items-summary', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: 'invalid username' });

  let { data, error } = await supabase
    .from('shopping_items')
    .select('id,username,store,name,price,note,link,created_at,want_rating')
    .eq('username', username)
    .order('want_rating', { ascending: false })
    .order('created_at', { ascending: false });

  // link 컬럼을 아직 DB에 추가하지 않았다면 링크 없이 동작 (schema.sql 마지막 줄 실행 전)
  if (error && /link/i.test(error.message)) {
    ({ data, error } = await supabase
      .from('shopping_items')
      .select('id,username,store,name,price,note,created_at,want_rating')
      .eq('username', username)
      .order('want_rating', { ascending: false })
      .order('created_at', { ascending: false }));
  }

  if (error) return res.status(500).json({ error: error.message });
  const origin = `${req.protocol}://${req.get('host')}`;
  const imageVersion = Date.now().toString(36);
  res.set('Cache-Control', 'private, max-age=15');
  res.json((data || []).map((item) => {
    if (item.store === '__settings__' && item.name === '__ui_settings__') {
      return { ...item, img: '', images: [], _summary: true };
    }
    return {
      ...item,
      img: `${origin}/share/${encodeURIComponent(username)}/${encodeURIComponent(item.id)}/image?v=${imageVersion}`,
      images: [],
      _summary: true,
    };
  }));
});

// list full items for a user
app.get('/api/users/:username/items', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: 'invalid username' });

  const { data, error } = await supabase
    .from('shopping_items')
    .select('*')
    .eq('username', username)
    .order('want_rating', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// fetch one full item only when its detail/editor is opened
app.get('/api/users/:username/items/:id', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: 'invalid username' });
  const { data, error } = await findOwnedItem(username, req.params.id);
  if (error || !data) return res.status(404).json({ error: 'not found' });
  res.json(data);
});

function clampRating(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(3, Math.round(n)));
}

function sanitizeLink(value) {
  const text = String(value || '').trim().slice(0, 500);
  if (!text) return '';
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return /^https?:$/.test(url.protocol) ? url.href : '';
  } catch (e) { return ''; }
}

function sanitizeImages(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((s) => typeof s === 'string' && s).slice(0, 20);
}

// add item for a user
app.post('/api/users/:username/items', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: 'invalid username' });

  const { store, name, price, note, img, want_rating, images, link } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'name is required' });
  }

  const row = {
    username,
    store: store || 'watsons',
    name: String(name).trim(),
    price: price || '',
    note: note || '',
    img: img || '',
    want_rating: clampRating(want_rating),
    images: sanitizeImages(images),
  };
  const cleanLink = sanitizeLink(link);
  let { data, error } = await supabase
    .from('shopping_items')
    .insert(cleanLink ? { ...row, link: cleanLink } : row)
    .select()
    .single();
  if (error && cleanLink && /link/i.test(error.message)) {
    return res.status(500).json({ error: '링크 저장용 컬럼이 아직 없어요 (schema.sql 마지막 줄을 Supabase에서 실행해 주세요)' });
  }

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(data);
});

// update an item (scoped to the owning user)
app.put('/api/users/:username/items/:id', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: 'invalid username' });

  const { store, name, price, note, img, want_rating, images, link } = req.body || {};
  const updates = {};
  if (store !== undefined) updates.store = store;
  if (name !== undefined) updates.name = String(name).trim();
  if (price !== undefined) updates.price = price;
  if (note !== undefined) updates.note = note;
  if (img !== undefined) updates.img = img;
  if (want_rating !== undefined) updates.want_rating = clampRating(want_rating);
  if (images !== undefined) updates.images = sanitizeImages(images);
  if (link !== undefined) updates.link = sanitizeLink(link);

  let { data, error } = await supabase
    .from('shopping_items')
    .update(updates)
    .eq('id', req.params.id)
    .eq('username', username)
    .select()
    .single();

  if (error && /link/i.test(error.message)) {
    return res.status(500).json({ error: '링크 저장용 컬럼이 아직 없어요 (schema.sql 마지막 줄을 Supabase에서 실행해 주세요)' });
  }
  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: 'not found' });
  res.json(data);
});

// delete an item (scoped to the owning user)
app.delete('/api/users/:username/items/:id', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: 'invalid username' });

  const { error } = await supabase
    .from('shopping_items')
    .delete()
    .eq('id', req.params.id)
    .eq('username', username);

  if (error) return res.status(500).json({ error: error.message });
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`bangkok-shopping-list server listening on ${PORT}`);
});
