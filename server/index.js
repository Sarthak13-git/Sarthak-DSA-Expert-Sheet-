import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { MongoClient } from 'mongodb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const PORT = Number(process.env.PORT || 5000);
const MONGODB_URI = process.env.MONGODB_URI;
const SESSION_SECRET = process.env.SESSION_SECRET || 'dsa_300_tracker_dev_secret_change_me';
const COOKIE_NAME = 'dsa_session';
const ONE_YEAR_DAYS = 365;
const ONE_YEAR_MS = ONE_YEAR_DAYS * 24 * 60 * 60 * 1000;

if (!MONGODB_URI) {
  console.error('Missing MONGODB_URI in environment.');
  process.exit(1);
}

const SEED_USERS = [
  { email: 'sarthak1356@gmail.com', password: String(81689) },
  { email: 'payal46245@gmail.com', password: String(93501) },
  { email: 'sarthakarora065@gmail.com', password: String(81681) },
];

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash).split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function signSession(email) {
  const payload = Buffer.from(
    JSON.stringify({ email, exp: Date.now() + ONE_YEAR_MS }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.email || typeof data.exp !== 'number' || Date.now() > data.exp) {
      return null;
    }
    return String(data.email);
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function getTodayKey(timestamp = Date.now()) {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createInitialActivity(email, now = Date.now()) {
  return {
    email,
    version: 1,
    createdAt: now,
    updatedAt: now,
    expiresAt: now + ONE_YEAR_MS,
    retentionDays: ONE_YEAR_DAYS,
    doneIds: {},
    savedIds: {},
    dailyLog: {},
  };
}

function toClientActivity(doc) {
  return {
    version: 1,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    expiresAt: doc.expiresAt,
    retentionDays: 365,
    doneIds: doc.doneIds || {},
    savedIds: doc.savedIds || {},
    dailyLog: doc.dailyLog || {},
  };
}

const client = new MongoClient(MONGODB_URI, {
  serverSelectionTimeoutMS: 8000,
});
let usersCollection = null;
let activitiesCollection = null;
let dbError = null;
let dbConnectingPromise = null;

async function ensureDb() {
  if (usersCollection && activitiesCollection) return;
  if (!dbConnectingPromise) {
    dbConnectingPromise = (async () => {
      try {
        await client.connect();
        const db = client.db('dsa_300_tracker');
        const users = db.collection('users');
        const activities = db.collection('activities');

        await users.createIndex({ email: 1 }, { unique: true });
        await activities.createIndex({ email: 1 }, { unique: true });

        for (const account of SEED_USERS) {
          const email = account.email.toLowerCase();
          const passwordHash = hashPassword(account.password);
          await users.updateOne(
            { email },
            {
              $set: { email, passwordHash, updatedAt: Date.now() },
              $setOnInsert: { createdAt: Date.now() },
            },
            { upsert: true }
          );
        }

        usersCollection = users;
        activitiesCollection = activities;
        dbError = null;
        console.log('Connected to MongoDB and verified 3 user accounts.');
      } catch (err) {
        dbError = err instanceof Error ? err.message : String(err);
        usersCollection = null;
        activitiesCollection = null;
        console.error('MongoDB connection error:', dbError);
        throw err;
      } finally {
        dbConnectingPromise = null;
      }
    })();
  }
  return dbConnectingPromise;
}

async function getOrCreateActivity(email) {
  const now = Date.now();
  const existing = await activitiesCollection.findOne({ email });
  if (!existing || typeof existing.expiresAt !== 'number' || now > existing.expiresAt) {
    const fresh = createInitialActivity(email, now);
    await activitiesCollection.updateOne({ email }, { $set: fresh }, { upsert: true });
    return fresh;
  }
  return existing;
}

const app = express();
app.use(express.json());

function setSessionCookie(res, email) {
  const token = signSession(email);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ONE_YEAR_MS,
  });
}

function requireAuth(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const email = verifySession(cookies[COOKIE_NAME]);
  if (!email) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  req.userEmail = email;
  next();
}

app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await ensureDb();
    next();
  } catch {
    res.status(503).json({
      error: `MongoDB not connected (${dbError || 'connection failed'}). Check MONGODB_URI in .env and Atlas Network Access.`,
    });
  }
});

app.get('/api/health', async (_req, res) => {
  try {
    await ensureDb();
    await client.db('dsa_300_tracker').command({ ping: 1 });
    res.json({ ok: true, database: 'mongodb' });
  } catch (err) {
    res.status(503).json({ ok: false, error: dbError || 'Database unavailable' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!rawEmail || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await usersCollection.findOne({ email: rawEmail });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    setSessionCookie(res, user.email);
    const activityDoc = await getOrCreateActivity(user.email);

    res.json({
      user: { email: user.email },
      activity: toClientActivity(activityDoc),
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Failed to sign in.' });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const user = await usersCollection.findOne({ email: req.userEmail });
    if (!user) {
      res.clearCookie(COOKIE_NAME, { path: '/' });
      return res.status(401).json({ error: 'Session invalid.' });
    }
    const activityDoc = await getOrCreateActivity(user.email);
    res.json({
      user: { email: user.email },
      activity: toClientActivity(activityDoc),
    });
  } catch (err) {
    console.error('Auth check error:', err);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.post('/api/activity/toggle-done', requireAuth, async (req, res) => {
  try {
    const questionId = Number(req.body?.questionId);
    if (!Number.isInteger(questionId) || questionId < 1 || questionId > 300) {
      return res.status(400).json({ error: 'Invalid questionId.' });
    }

    const current = await getOrCreateActivity(req.userEmail);
    const now = Date.now();
    const today = getTodayKey(now);
    const key = String(questionId);

    const nextDone = { ...(current.doneIds || {}) };
    const nextDaily = { ...(current.dailyLog || {}) };

    if (nextDone[key]) {
      const prevTimestamp = nextDone[key];
      const prevDay = getTodayKey(prevTimestamp);
      delete nextDone[key];
      if (nextDaily[prevDay] && nextDaily[prevDay] > 0) {
        nextDaily[prevDay] -= 1;
        if (nextDaily[prevDay] === 0) {
          delete nextDaily[prevDay];
        }
      }
    } else {
      nextDone[key] = now;
      nextDaily[today] = (nextDaily[today] || 0) + 1;
    }

    const updated = {
      ...current,
      doneIds: nextDone,
      dailyLog: nextDaily,
      updatedAt: now,
      expiresAt: now + ONE_YEAR_MS,
      retentionDays: ONE_YEAR_DAYS,
    };

    await activitiesCollection.updateOne(
      { email: req.userEmail },
      {
        $set: {
          doneIds: updated.doneIds,
          dailyLog: updated.dailyLog,
          updatedAt: updated.updatedAt,
          expiresAt: updated.expiresAt,
          retentionDays: updated.retentionDays,
        },
      }
    );

    res.json({ activity: toClientActivity(updated) });
  } catch (err) {
    console.error('Toggle done error:', err);
    res.status(500).json({ error: 'Failed to update question status.' });
  }
});

app.post('/api/activity/toggle-saved', requireAuth, async (req, res) => {
  try {
    const questionId = Number(req.body?.questionId);
    if (!Number.isInteger(questionId) || questionId < 1 || questionId > 300) {
      return res.status(400).json({ error: 'Invalid questionId.' });
    }

    const current = await getOrCreateActivity(req.userEmail);
    const now = Date.now();
    const key = String(questionId);
    const nextSaved = { ...(current.savedIds || {}) };

    if (nextSaved[key]) {
      delete nextSaved[key];
    } else {
      nextSaved[key] = now;
    }

    const updated = {
      ...current,
      savedIds: nextSaved,
      updatedAt: now,
      expiresAt: now + ONE_YEAR_MS,
      retentionDays: ONE_YEAR_DAYS,
    };

    await activitiesCollection.updateOne(
      { email: req.userEmail },
      {
        $set: {
          savedIds: updated.savedIds,
          updatedAt: updated.updatedAt,
          expiresAt: updated.expiresAt,
          retentionDays: updated.retentionDays,
        },
      }
    );

    res.json({ activity: toClientActivity(updated) });
  } catch (err) {
    console.error('Toggle saved error:', err);
    res.status(500).json({ error: 'Failed to update saved state.' });
  }
});

app.post('/api/activity/reset', requireAuth, async (req, res) => {
  try {
    const fresh = createInitialActivity(req.userEmail);
    await activitiesCollection.updateOne(
      { email: req.userEmail },
      { $set: fresh },
      { upsert: true }
    );
    res.json({ activity: toClientActivity(fresh) });
  } catch (err) {
    console.error('Reset error:', err);
    res.status(500).json({ error: 'Failed to reset progress.' });
  }
});

if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  app.use(express.static(DIST_DIR));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  ensureDb().catch(() => {
    // Error already logged; server stays up so UI can display clear DB status
  });
});
