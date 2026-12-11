import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '../server-data');
const DIST_DIR = path.resolve(__dirname, '../dist');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || process.env.API_PORT || 3001);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStaticIfExists(res, pathname) {
  if (!fs.existsSync(DIST_DIR)) return false;
  let safePath = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!safePath) safePath = 'index.html';
  let filePath = path.resolve(DIST_DIR, safePath);
  if (!filePath.startsWith(DIST_DIR)) return false;

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback for client routes
    filePath = path.join(DIST_DIR, 'index.html');
    if (!fs.existsSync(filePath)) return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

fs.mkdirSync(DATA_DIR, { recursive: true });

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, origHash] = String(stored || '').split(':');
  if (!salt || !origHash) return false;
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(origHash, 'hex'));
}

function createInitialDb() {
  return {
    users: [
      {
        id: 'user-engineer1',
        username: 'engineer1',
        fullName: 'นายนิธิพันธ์ ประเสริฐศรี',
        position: 'ผู้ควบคุมงาน',
        role: 'user',
        passwordHash: hashPassword('1234'),
        createdAt: new Date().toISOString(),
      },
      {
        id: 'user-admin',
        username: 'admin',
        fullName: 'นายธราเทพ ทองเบ้า',
        position: 'ผู้อำนวยการกองช่าง',
        role: 'admin',
        passwordHash: hashPassword('1234'),
        createdAt: new Date().toISOString(),
      },
    ],
    sessions: {},
    projects: [],
  };
}

function loadDb() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.projects)) {
        parsed.sessions = parsed.sessions || {};
        return parsed;
      }
    }
  } catch {
    // fallback to fresh DB
  }
  const fresh = createInitialDb();
  saveDb(fresh);
  return fresh;
}

function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

let db = loadDb();

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 25 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthUser(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const userId = db.sessions[token];
  if (!userId) return null;
  return db.users.find((u) => u.id === userId) || null;
}

function sanitizeUser(u) {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    position: u.position,
    role: u.role,
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    });
    res.end();
    return;
  }

  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  try {
    // Serve built frontend static files for any non-/api route in production
    if (!pathname.startsWith('/api')) {
      if (serveStaticIfExists(res, pathname)) return;
      return sendJson(res, 404, { error: 'Frontend not built yet. Run npm run build.' });
    }

    // Health check
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, users: db.users.length, projects: db.projects.length });
    }

    // Register
    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await readBody(req);
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      const fullName = String(body.fullName || '').trim();
      const position = String(body.position || 'ผู้ควบคุมงาน').trim();

      if (username.length < 3) {
        return sendJson(res, 400, { error: 'ชื่อผู้ใช้ (ID) ต้องมีอย่างน้อย 3 ตัวอักษร' });
      }
      if (password.length < 4) {
        return sendJson(res, 400, { error: 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร' });
      }
      if (!fullName) {
        return sendJson(res, 400, { error: 'กรุณากรอกชื่อ-นามสกุล' });
      }
      if (db.users.some((u) => u.username.toLowerCase() === username)) {
        return sendJson(res, 409, { error: 'ชื่อผู้ใช้ (ID) นี้ถูกใช้งานแล้ว กรุณาใช้ชื่ออื่น' });
      }

      const newUser = {
        id: `user-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        username,
        fullName,
        position,
        role: 'user',
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(newUser);
      const token = crypto.randomBytes(32).toString('hex');
      db.sessions[token] = newUser.id;
      saveDb(db);
      return sendJson(res, 201, { token, user: sanitizeUser(newUser) });
    }

    // Login
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req);
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = db.users.find((u) => u.username.toLowerCase() === username);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'ชื่อผู้ใช้ (ID) หรือรหัสผ่านไม่ถูกต้อง' });
      }
      const token = crypto.randomBytes(32).toString('hex');
      db.sessions[token] = user.id;
      saveDb(db);
      return sendJson(res, 200, { token, user: sanitizeUser(user) });
    }

    // Me
    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบ' });
      return sendJson(res, 200, { user: sanitizeUser(user) });
    }

    // Logout
    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (token && db.sessions[token]) {
        delete db.sessions[token];
        saveDb(db);
      }
      return sendJson(res, 200, { ok: true });
    }

    // Protected project routes
    const authUser = getAuthUser(req);
    if (!authUser) {
      return sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' });
    }

    // GET /api/projects
    if (req.method === 'GET' && pathname === '/api/projects') {
      const scope = urlObj.searchParams.get('scope');
      const allowAll = authUser.role === 'admin' && scope === 'all';
      const list = allowAll
        ? db.projects
        : db.projects.filter((p) => p.ownerId === authUser.id);
      return sendJson(res, 200, { projects: list });
    }

    // PUT /api/projects/:id (create or update)
    const putMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
    if (req.method === 'PUT' && putMatch) {
      const projId = decodeURIComponent(putMatch[1]);
      const body = await readBody(req);
      const existingIdx = db.projects.findIndex((p) => p.id === projId);

      if (existingIdx !== -1) {
        const existing = db.projects[existingIdx];
        if (existing.ownerId !== authUser.id && authUser.role !== 'admin') {
          return sendJson(res, 403, { error: 'คุณไม่มีสิทธิ์แก้ไขโครงการของผู้ใช้อื่น' });
        }
        db.projects[existingIdx] = {
          ...body,
          id: projId,
          ownerId: existing.ownerId,
          ownerName: existing.ownerName,
          updatedAt: new Date().toISOString(),
        };
      } else {
        db.projects.push({
          ...body,
          id: projId,
          ownerId: authUser.id,
          ownerName: authUser.fullName,
          updatedAt: new Date().toISOString(),
        });
      }
      saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    // DELETE /api/projects/:id
    if (req.method === 'DELETE' && putMatch) {
      const projId = decodeURIComponent(putMatch[1]);
      const existing = db.projects.find((p) => p.id === projId);
      if (!existing) return sendJson(res, 404, { error: 'ไม่พบโครงการ' });
      if (existing.ownerId !== authUser.id && authUser.role !== 'admin') {
        return sendJson(res, 403, { error: 'คุณไม่มีสิทธิ์ลบโครงการของผู้ใช้อื่น' });
      }
      db.projects = db.projects.filter((p) => p.id !== projId);
      saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[API] Construction Tracking Auth & DB server listening on http://localhost:${PORT}`);
});
