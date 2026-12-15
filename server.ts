import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, unlinkSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = join(__dirname, "uploads");
const DB_PATH = join(__dirname, "data", "family.db");
const PORT = 3000;
const SITE_PASSWORD = process.env.SITE_PASSWORD || "";
const AUTH_ENABLED = SITE_PASSWORD.length > 0;

const SESSION_MAX_AGE_DAYS = 30;

function getSessionToken(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)session=([^;]+)/);
  return match ? match[1] : null;
}

function sessionExists(token: string): boolean {
  const row = db.query(
    "SELECT 1 AS ok FROM sessions WHERE token = ? AND created_at > datetime('now', ?)"
  ).get(token, `-${SESSION_MAX_AGE_DAYS} days`);
  return !!row;
}

function isAuthenticated(req: Request): boolean {
  if (!AUTH_ENABLED) return true;
  const token = getSessionToken(req);
  if (!token) return false;
  return sessionExists(token);
}

function getSessionCookie(token: string): string {
  return `session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${30 * 24 * 3600}`;
}

function clearSessionCookie(): string {
  return "session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0";
}

function handleAuthLogin(req: Request): Promise<Response> {
  return req.json().then((body: { password?: string }) => {
    if (!body.password || body.password !== SITE_PASSWORD) {
      return Response.json({ error: "Wrong password" }, { status: 401 });
    }
    const token = crypto.randomUUID();
    db.run("INSERT INTO sessions (token) VALUES (?)", [token]);
    db.run("DELETE FROM sessions WHERE created_at <= datetime('now', ?)", [`-${SESSION_MAX_AGE_DAYS} days`]);
    const countRow = db.query("SELECT COUNT(*) AS count FROM sessions").get() as { count: number };
    console.log(`[AUTH] login (total sessions: ${countRow.count})`);
    return new Response(JSON.stringify({ success: true }), {
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": getSessionCookie(token),
        "X-Auth-Enabled": "1",
      },
    });
  }).catch(() => Response.json({ error: "Invalid JSON" }, { status: 400 }));
}

function handleAuthLogout(req: Request): Response {
  const token = getSessionToken(req);
  if (token) db.run("DELETE FROM sessions WHERE token = ?", [token]);
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": clearSessionCookie() },
  });
}

if (!existsSync(UPLOADS_DIR)) {
  mkdirSync(UPLOADS_DIR, { recursive: true });
}

const db = new Database(DB_PATH);
db.run(`
  CREATE TABLE IF NOT EXISTS family_tree (
    id         INTEGER PRIMARY KEY DEFAULT 1,
    name       TEXT    NOT NULL DEFAULT 'My Family',
    data       TEXT    NOT NULL DEFAULT '[]',
    updated_at DATETIME DEFAULT (datetime('now'))
  )
`);
db.run(`
  CREATE TABLE IF NOT EXISTS images (
    id          TEXT PRIMARY KEY,
    filename    TEXT NOT NULL,
    mime_type   TEXT NOT NULL,
    uploaded_at DATETIME DEFAULT (datetime('now'))
  )
`);
db.run(`
  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    created_at DATETIME DEFAULT (datetime('now'))
  )
`);
db.run(`INSERT OR IGNORE INTO family_tree (id, data) VALUES (1, '[]')`);
db.run(`DELETE FROM sessions WHERE created_at <= datetime('now', ?)`, [`-${SESSION_MAX_AGE_DAYS} days`]);

const imageColumns = db.query("PRAGMA table_info(images)").all() as { name: string }[];
if (!imageColumns.some((column) => column.name === "orphaned_at")) {
  db.run("ALTER TABLE images ADD COLUMN orphaned_at DATETIME");
}

interface ClientEntry {
  id: string
  controller: ReadableStreamDefaultController
}

interface LockState {
  clientId: string
  lastActivity: number
}

let clients: Map<string, ClientEntry> = new Map()
let lock: LockState | null = null

const LOCK_TIMEOUT = 15 * 60 * 1000

function sendEvent(controller: ReadableStreamDefaultController, event: object) {
  try {
    const data = `data: ${JSON.stringify(event)}\n\n`
    controller.enqueue(new TextEncoder().encode(data))
  } catch { /* stream already closed */ }
}

function broadcast(event: object, exclude?: string) {
  for (const [id, client] of clients) {
    if (id !== exclude) {
      sendEvent(client.controller, event)
    }
  }
}

function sendToClient(clientId: string, event: object) {
  const client = clients.get(clientId)
  if (client) sendEvent(client.controller, event)
}

setInterval(() => {
  if (lock && Date.now() - lock.lastActivity > LOCK_TIMEOUT) {
    const expiredClientId = lock.clientId
    lock = null
    console.log(`[LOCK] expired after inactivity: ${expiredClientId.slice(0,8)}`)
    sendToClient(expiredClientId, { type: "lock_expired" })
    broadcast({ type: "unlocked" }, expiredClientId)
  }
}, 30_000)

function handleEvents(req: Request): Response {
  const clientId = crypto.randomUUID()
  const keepaliveId = setInterval(() => {
    try {
      controller.enqueue(new TextEncoder().encode(": keepalive\n\n"))
    } catch { clearInterval(keepaliveId) }
  }, 25_000)
  let controller: ReadableStreamDefaultController
  const stream = new ReadableStream({
    start(ctrl) {
      controller = ctrl
      clients.set(clientId, { id: clientId, controller })
      sendEvent(controller, { type: "welcome", clientId, locked: lock !== null })
      console.log(`[SSE] client connected: ${clientId.slice(0,8)} (total: ${clients.size})`)
    }
  })

  req.signal.addEventListener("abort", () => {
    clearInterval(keepaliveId)
    clients.delete(clientId)
    const wasLockHolder = lock && lock.clientId === clientId
    console.log(`[SSE] client disconnected: ${clientId.slice(0,8)} (was lock holder: ${wasLockHolder}, remaining: ${clients.size})`)
    if (wasLockHolder) {
      lock = null
      broadcast({ type: "unlocked" })
      console.log(`[LOCK] released via disconnect: ${clientId.slice(0,8)}`)
    }
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    }
  })
}

function handleLockAcquire(req: Request): Promise<Response> {
  return req.json().then((body: { clientId: string }) => {
    if (lock && lock.clientId !== body.clientId) {
      console.log(`[LOCK] acquire rejected (409): ${body.clientId.slice(0,8)}, held by ${lock.clientId.slice(0,8)}`)
      return new Response(null, { status: 409 })
    }
    lock = { clientId: body.clientId, lastActivity: Date.now() }
    console.log(`[LOCK] acquired: ${body.clientId.slice(0,8)}`)
    broadcast({ type: "locked" }, body.clientId)
    return new Response(null, { status: 200 })
  }).catch(() => new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 }))
}

function handleLockRelease(clientId: string): Response {
  if (!lock || lock.clientId !== clientId) return new Response(null, { status: 404 })
  lock = null
  console.log(`[LOCK] released: ${clientId.slice(0,8)}`)
  broadcast({ type: "unlocked" })
  return new Response(null, { status: 200 })
}

function handleLockHeartbeat(req: Request): Promise<Response> {
  return req.json().then((body: { clientId?: string }) => {
    if (!lock || lock.clientId !== body?.clientId) {
      return new Response(null, { status: 404 })
    }
    lock.lastActivity = Date.now()
    return new Response(null, { status: 200 })
  }).catch(() => Response.json({ error: "Invalid JSON" }, { status: 400 }))
}

async function handleTreeGet(req: Request): Promise<Response> {
  const row = db.query("SELECT data FROM family_tree WHERE id = 1").get() as { data: string } | null;
  if (!row) return Response.json({ error: "Tree not found" }, { status: 404 });
  return Response.json(JSON.parse(row.data));
}

function handleTreeMetaGet(): Response {
  const row = db.query("SELECT name FROM family_tree WHERE id = 1").get() as { name: string } | null;
  return Response.json({ name: row?.name ?? "My Family" });
}

async function handleTreeNamePut(req: Request): Promise<Response> {
  try {
    const body = await req.json() as { name?: string };
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return Response.json({ error: "Name is required" }, { status: 400 });
    if (name.length > 100) return Response.json({ error: "Name is too long" }, { status: 400 });
    db.run("UPDATE family_tree SET name = ?, updated_at = datetime('now') WHERE id = 1", [name]);
    broadcast({ type: "tree_name_updated", name });
    return Response.json({ name });
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
}

const ORPHAN_GRACE_SECONDS = 300;

function extractReferencedUploads(data: unknown): Set<string> {
  const json = JSON.stringify(data);
  const references = new Set<string>();
  for (const match of json.matchAll(/\/uploads\/([A-Za-z0-9_.-]+)/g)) {
    references.add(match[1]);
  }
  return references;
}

function cleanupOrphanedImages(graceSeconds = ORPHAN_GRACE_SECONDS): void {
  const rows = db.query(
    "SELECT id, filename FROM images WHERE orphaned_at IS NOT NULL AND orphaned_at <= datetime('now', ?)"
  ).all(`-${graceSeconds} seconds`) as { id: string; filename: string }[];

  for (const row of rows) {
    const thumbPath = join(UPLOADS_DIR, row.filename);
    const fullFilename = row.filename.replace(/_thumb\.webp$/, "_full.webp");
    const fullPath = join(UPLOADS_DIR, fullFilename);
    for (const filePath of [thumbPath, fullPath]) {
      try {
        if (existsSync(filePath)) unlinkSync(filePath);
      } catch (error) {
        console.error(`[IMAGES] failed to delete ${filePath}:`, error);
      }
    }
    db.run("DELETE FROM images WHERE id = ?", [row.id]);
    console.log(`[IMAGES] removed orphaned image: ${row.id}`);
  }
}

function syncOrphanedImages(data: unknown): void {
  const referenced = extractReferencedUploads(data);
  const rows = db.query("SELECT id, filename FROM images").all() as { id: string; filename: string }[];
  for (const row of rows) {
    if (referenced.has(row.filename)) {
      db.run("UPDATE images SET orphaned_at = NULL WHERE id = ?", [row.id]);
    } else {
      db.run("UPDATE images SET orphaned_at = datetime('now') WHERE id = ? AND orphaned_at IS NULL", [row.id]);
    }
  }
  cleanupOrphanedImages();
}

cleanupOrphanedImages();
setInterval(() => cleanupOrphanedImages(), 5 * 60 * 1000);

async function handleTreePut(req: Request): Promise<Response> {
  const url = new URL(req.url)
  const senderId = url.searchParams.get("clientId")

  try {
    const data = await req.json();
    const dataStr = JSON.stringify(data);
    db.run("UPDATE family_tree SET data = ?, updated_at = datetime('now') WHERE id = 1", [dataStr]);

    if (lock && senderId && lock.clientId === senderId) {
      lock.lastActivity = Date.now()
    }

    syncOrphanedImages(data)
    broadcast({ type: "tree_updated" }, senderId || undefined)

    return Response.json({ success: true });
  } catch (e) {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
}

async function handleImageUpload(req: Request, personId: string): Promise<Response> {
  const formData = await req.formData()
  const thumbnail = formData.get("thumbnail")
  const full = formData.get("full")
  
  if (!thumbnail || !(thumbnail instanceof File)) {
    return Response.json({ error: "No thumbnail uploaded" }, { status: 400 })
  }
  if (!full || !(full instanceof File)) {
    return Response.json({ error: "No full image uploaded" }, { status: 400 })
  }

  const timestamp = Date.now()
  const thumbFilename = `${personId}_thumb.webp`
  const fullFilename = `${personId}_full.webp`
  
  const thumbPath = join(UPLOADS_DIR, thumbFilename)
  const fullPath = join(UPLOADS_DIR, fullFilename)

  const [thumbBuffer, fullBuffer] = await Promise.all([
    thumbnail.arrayBuffer(),
    full.arrayBuffer()
  ])
  
  await Promise.all([
    Bun.write(thumbPath, thumbBuffer),
    Bun.write(fullPath, fullBuffer)
  ])

  db.run(
    "INSERT OR REPLACE INTO images (id, filename, mime_type) VALUES (?, ?, ?)",
    [personId, thumbFilename, "image/webp"]
  )

  return Response.json({ 
    thumbnailUrl: `/uploads/${thumbFilename}?v=${timestamp}`,
    fullUrl: `/uploads/${fullFilename}?v=${timestamp}`
  })
}

async function handleStaticFile(req: Request, filename: string): Promise<Response> {
  const filepath = join(UPLOADS_DIR, filename);
  const file = Bun.file(filepath);
  if (!(await file.exists())) {
    return new Response("Not found", { status: 404 });
  }
  const url = new URL(req.url);
  const cacheControl = url.searchParams.has("v")
    ? "public, max-age=31536000, immutable"
    : "public, max-age=3600";
  const headers = new Headers({ "Cache-Control": cacheControl });
  if (file.type) headers.set("Content-Type", file.type);
  return new Response(file, { headers });
}

function serveVueBuild(req: Request): Promise<Response> | Response {
  const url = new URL(req.url);
  let pathname = url.pathname;
  
  if (pathname === "/") pathname = "/index.html";
  
  const filePath = join(__dirname, "client", "dist", pathname);
  const file = Bun.file(filePath);
  const isHashedAsset = pathname.startsWith("/assets/");
  const cacheControl = isHashedAsset
    ? "public, max-age=31536000, immutable"
    : "no-cache";
  
  return file.exists().then(exists => {
    if (exists) return new Response(file, { headers: { "Cache-Control": cacheControl } });
    const indexFile = Bun.file(join(__dirname, "client", "dist", "index.html"));
    return indexFile.exists().then(indexExists => {
      if (indexExists) return new Response(indexFile, { headers: { "Cache-Control": "no-cache" } });
      return new Response("Not found", { status: 404 });
    });
  });
}

async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const pathname = url.pathname;

  if (pathname === "/api/auth/login" && req.method === "POST") {
    if (!AUTH_ENABLED) return Response.json({ success: true });
    return handleAuthLogin(req);
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    if (!AUTH_ENABLED) return new Response(null, { status: 204 });
    return handleAuthLogout(req);
  }

  if (pathname === "/api/auth/check" && req.method === "GET") {
    const authHeaders = { "X-Auth-Enabled": AUTH_ENABLED ? "1" : "0" };
    const ok = !AUTH_ENABLED || isAuthenticated(req);
    return new Response(null, { status: ok ? 200 : 401, headers: authHeaders });
  }

  if (AUTH_ENABLED && !isAuthenticated(req)) {
    if (pathname.startsWith("/api/") || pathname.startsWith("/uploads/")) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (req.method === "GET" && pathname === "/api/tree") {
    return handleTreeGet(req);
  }

  if (req.method === "GET" && pathname === "/api/tree-meta") {
    return handleTreeMetaGet();
  }

  if (req.method === "PUT" && pathname === "/api/tree-name") {
    return handleTreeNamePut(req);
  }

  if (req.method === "GET" && pathname === "/api/events") {
    return handleEvents(req);
  }

  if (req.method === "POST" && pathname === "/api/lock") {
    return handleLockAcquire(req);
  }

  if (req.method === "POST" && pathname === "/api/lock/heartbeat") {
    return handleLockHeartbeat(req);
  }

  if (req.method === "DELETE" && pathname === "/api/lock") {
    const clientId = url.searchParams.get("clientId")
    if (!clientId) return Response.json({ error: "Missing clientId" }, { status: 400 })
    return handleLockRelease(clientId);
  }

  if (req.method === "PUT" && pathname === "/api/tree") {
    return handleTreePut(req);
  }

  const imageUploadMatch = pathname.match(/^\/api\/images\/([^/]+)$/);
  if (req.method === "POST" && imageUploadMatch?.[1]) {
    return handleImageUpload(req, imageUploadMatch[1]);
  }

  if (pathname.startsWith("/uploads/")) {
    const filename = pathname.replace("/uploads/", "");
    return handleStaticFile(req, filename);
  }

  if (pathname.startsWith("/api/")) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  return serveVueBuild(req);
}

console.log(`Server running on http://localhost:${PORT}`);
Bun.serve({ port: PORT, hostname: "0.0.0.0", fetch: handleRequest, idleTimeout: 255 });
