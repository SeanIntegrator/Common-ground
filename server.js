// Common Ground — tiny zero-dependency server.
// Stores each room's picks in data/<room>.json and pushes live updates over SSE.

const http = require('http');
const fs = require('fs');
const path = require('path');

// Public Mapbox token. Safe to commit (public tokens are meant to be exposed in the
// browser), but restrict it to your deployed URL in the Mapbox account settings.
// Override with the MAPBOX_TOKEN env var.
const MAPBOX_TOKEN = process.env.MAPBOX_TOKEN ||
  'pk.eyJ1Ijoic2Vhbi1zdGFuZmllbGQiLCJhIjoiY2xlNHMwbm5kMDYyNTN1bzdqMjY2N3k5eiJ9.fQBlvOS7fKOau7kAwzRCRQ';

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_PICKS = 300;

fs.mkdirSync(DATA_DIR, { recursive: true });

const rooms = new Map();      // room -> state
const listeners = new Map();  // room -> Set<res>

const cleanRoom = (r) =>
  (String(r || 'default').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32)) || 'default';

const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 6);

function load(room) {
  if (rooms.has(room)) return rooms.get(room);
  let state = { a: [], b: [], names: {}, updated: 0 };
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, room + '.json'), 'utf8'));
    state = { a: raw.a || [], b: raw.b || [], names: raw.names || {}, updated: raw.updated || 0 };
  } catch (_) { /* new room */ }
  rooms.set(room, state);
  return state;
}

function save(room, state) {
  state.updated = Date.now();
  fs.writeFile(path.join(DATA_DIR, room + '.json'), JSON.stringify(state), (err) => {
    if (err) console.error('could not write room', room, err.message);
  });
  const payload = `data: ${JSON.stringify(state)}\n\n`;
  for (const res of listeners.get(room) || []) res.write(payload);
}

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 1e4) { reject(new Error('body too large')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch (e) { reject(e); }
    });
  });
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR)) return json(res, 403, { error: 'nope' });
  fs.readFile(file, (err, buf) => {
    if (err) return json(res, 404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const room = cleanRoom(url.searchParams.get('room'));

  if (url.pathname === '/api/config') {
    return json(res, 200, { token: MAPBOX_TOKEN || null });
  }

  if (url.pathname === '/api/state') {
    return json(res, 200, load(room));
  }

  if (url.pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`data: ${JSON.stringify(load(room))}\n\n`);
    if (!listeners.has(room)) listeners.set(room, new Set());
    listeners.get(room).add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(ping);
      listeners.get(room).delete(res);
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/toggle') {
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'bad body' }); }
    const side = body.side === 'b' ? 'b' : 'a';
    const code = cleanCode(body.code);
    if (!code) return json(res, 400, { error: 'missing country code' });

    const state = load(room);
    const i = state[side].indexOf(code);
    if (i >= 0) state[side].splice(i, 1);
    else if (state[side].length < MAX_PICKS) state[side].push(code);
    if (body.name) state.names[code] = String(body.name).slice(0, 80);

    save(room, state);
    return json(res, 200, state);
  }

  if (req.method === 'POST' && url.pathname === '/api/clear') {
    let body;
    try { body = await readBody(req); } catch { return json(res, 400, { error: 'bad body' }); }
    const state = load(room);
    if (body.side === 'all') { state.a = []; state.b = []; }
    else state[body.side === 'b' ? 'b' : 'a'] = [];
    save(room, state);
    return json(res, 200, state);
  }

  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => console.log(`Common Ground running on http://localhost:${PORT}`));
