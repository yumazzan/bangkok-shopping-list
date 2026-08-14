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
app.use(cors());
app.use(express.json({ limit: '8mb' }));

function normalizeUsername(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > 40) return null;
  return trimmed;
}

app.get('/health', (req, res) => res.json({ ok: true }));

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

// list items for a user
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

function clampRating(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(3, Math.round(n)));
}

function sanitizeImages(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((s) => typeof s === 'string' && s).slice(0, 20);
}

// add item for a user
app.post('/api/users/:username/items', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: 'invalid username' });

  const { store, name, price, note, img, want_rating, images } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'name is required' });
  }

  const { data, error } = await supabase
    .from('shopping_items')
    .insert({
      username,
      store: store || 'watsons',
      name: String(name).trim(),
      price: price || '',
      note: note || '',
      img: img || '',
      want_rating: clampRating(want_rating),
      images: sanitizeImages(images),
    })
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(data);
});

// update an item (scoped to the owning user)
app.put('/api/users/:username/items/:id', async (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) return res.status(400).json({ error: 'invalid username' });

  const { store, name, price, note, img, want_rating, images } = req.body || {};
  const updates = {};
  if (store !== undefined) updates.store = store;
  if (name !== undefined) updates.name = String(name).trim();
  if (price !== undefined) updates.price = price;
  if (note !== undefined) updates.note = note;
  if (img !== undefined) updates.img = img;
  if (want_rating !== undefined) updates.want_rating = clampRating(want_rating);
  if (images !== undefined) updates.images = sanitizeImages(images);

  const { data, error } = await supabase
    .from('shopping_items')
    .update(updates)
    .eq('id', req.params.id)
    .eq('username', username)
    .select()
    .single();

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
