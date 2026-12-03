// Deep Dive: a tiny Node.js server (no dependencies).
// Serves the game from /public and keeps a high-score table in scores.json.

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const SCORES_FILE = path.join(__dirname, 'scores.json');
const MAX_SCORES = 10;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function loadScores() {
  try {
    const data = JSON.parse(fs.readFileSync(SCORES_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveScores(scores) {
  fs.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2));
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req, limit = 2048) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > limit) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

async function handleScores(req, res) {
  if (req.method === 'GET') {
    return sendJson(res, 200, loadScores());
  }

  if (req.method === 'POST') {
    try {
      const { name, score } = JSON.parse(await readBody(req));
      const cleanName = String(name || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 8) || 'DIVER';
      const cleanScore = Math.floor(Number(score));

      if (!Number.isFinite(cleanScore) || cleanScore < 0 || cleanScore > 1000000) {
        return sendJson(res, 400, { error: 'Invalid score' });
      }

      const scores = loadScores();
      scores.push({ name: cleanName, score: cleanScore, date: new Date().toISOString() });
      scores.sort((a, b) => b.score - a.score);
      const top = scores.slice(0, MAX_SCORES);
      saveScores(top);
      return sendJson(res, 200, top);
    } catch {
      return sendJson(res, 400, { error: 'Bad request' });
    }
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}

function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  } catch {
    res.writeHead(400);
    return res.end('Bad request');
  }

  const filePath = path.join(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/api/scores') return handleScores(req, res);
  serveStatic(req, res, pathname);
});

server.listen(PORT, () => {
  console.log(`Deep Dive is running at http://localhost:${PORT}`);
});
