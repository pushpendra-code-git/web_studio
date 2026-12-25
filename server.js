"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const { rateLimit } = require("express-rate-limit");
const Razorpay = require("razorpay");
const mediaLibrary = require("./data/mediaLibrary.json");
const {
  courses,
  categories,
  demoClasses,
  COURSE_VALIDITY_DAYS,
  findCourse,
  getEffectivePriceInr,
  toPublicCourse
} = require("./catalog");

const SESSION_COOKIE = "learnloop_session";
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;
const DOUBT_IMAGE_MAX_BYTES = 1024 * 1024;

function detectDoubtImageMimeType(image) {
  if (
    image.length >= 8 &&
    image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return "image/png";
  if (image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    image.length >= 12 &&
    image.toString("ascii", 0, 4) === "RIFF" &&
    image.toString("ascii", 8, 12) === "WEBP"
  ) return "image/webp";
  return null;
}

function decodeDoubtImage(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) return null;
  const image = Buffer.from(match[2], "base64");
  if (
    image.length === 0 ||
    image.length > DOUBT_IMAGE_MAX_BYTES ||
    image.toString("base64") !== match[2] ||
    detectDoubtImageMimeType(image) !== match[1]
  ) return null;
  return { mimeType: match[1], data: image };
}

function openDatabase(databasePath) {
  const resolvedPath = path.resolve(databasePath || process.env.DB_PATH || "./data/learnloop.sqlite");
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const db = new Database(resolvedPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gateway_order_id TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      payment_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS enrollments (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id TEXT NOT NULL,
      payment_id TEXT,
      enrolled_at TEXT NOT NULL,
      expires_at TEXT,
      PRIMARY KEY (user_id, course_id)
    );
    CREATE TABLE IF NOT EXISTS lesson_progress (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL,
      completed_at TEXT NOT NULL,
      PRIMARY KEY (user_id, lesson_id)
    );
  `);
  const enrollmentColumns = db.prepare("PRAGMA table_info(enrollments)").all();
  if (!enrollmentColumns.some((column) => column.name === "expires_at")) {
    db.exec("ALTER TABLE enrollments ADD COLUMN expires_at TEXT");
  }
  const userColumns = db.prepare("PRAGMA table_info(users)").all();
  if (!userColumns.some((column) => column.name === "role")) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin'))");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS doubts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic TEXT NOT NULL,
      question TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'answered')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      image_mime_type TEXT,
      image_data BLOB,
      CHECK ((image_mime_type IS NULL) = (image_data IS NULL))
    );
    CREATE INDEX IF NOT EXISTS doubts_user_status_idx ON doubts(user_id, status, created_at);
    CREATE TABLE IF NOT EXISTS doubt_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doubt_id INTEGER NOT NULL REFERENCES doubts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS doubt_replies_doubt_idx ON doubt_replies(doubt_id, created_at);
  `);
  return db;
}

function safeUser(row) {
  if (!row) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

function getActiveEnrollments(db, userId) {
  const now = new Date().toISOString();
  return db.prepare(`
    SELECT course_id FROM enrollments
    WHERE user_id = ? AND (expires_at IS NULL OR julianday(expires_at) > julianday(?))
  `).all(userId, now);
}

function hasActiveEnrollment(db, userId, courseId) {
  const now = new Date().toISOString();
  return Boolean(db.prepare(`
    SELECT 1 FROM enrollments
    WHERE user_id = ? AND course_id = ?
      AND (expires_at IS NULL OR julianday(expires_at) > julianday(?))
  `).get(userId, courseId, now));
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function readCookie(request, name) {
  const header = request.headers.cookie || "";
  const pair = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  if (!pair) return null;
  try {
    return decodeURIComponent(pair.slice(name.length + 1));
  } catch {
    return null;
  }
}

function signatureMatches(expected, actual) {
  if (typeof actual !== "string" || !/^[a-f0-9]{64}$/i.test(actual)) return false;
  const expectedBuffer = Buffer.from(expected, "hex");
  const actualBuffer = Buffer.from(actual, "hex");
  return expectedBuffer.length === actualBuffer.length && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

function createRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

function createApp(options = {}) {
  const db = options.db || openDatabase(options.dbPath);
  const app = express();
  app.locals.db = db;
  app.locals.close = () => db.close();
  app.disable("x-powered-by");
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        connectSrc: ["'self'", "https://api.razorpay.com"],
        frameAncestors: ["'self'"],
        frameSrc: ["'self'", "blob:", "https:", "https://www.youtube-nocookie.com", "https://api.razorpay.com", "https://checkout.razorpay.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        mediaSrc: ["'self'", "blob:", "https:"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'", "https://checkout.razorpay.com"],
        styleSrc: ["'self'"]
      }
    },
    crossOriginEmbedderPolicy: false
  }));

  app.post("/api/payments/webhook", express.raw({ type: "application/json", limit: "64kb" }), (request, response, next) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return response.status(503).json({ error: "Payment webhook is not configured." });
    if (!Buffer.isBuffer(request.body)) return response.status(400).json({ error: "Webhook payload must be JSON." });
    const suppliedSignature = request.get("x-razorpay-signature");
    const expectedSignature = crypto.createHmac("sha256", secret).update(request.body).digest("hex");
    if (!signatureMatches(expectedSignature, suppliedSignature)) {
      return response.status(400).json({ error: "Invalid webhook signature." });
    }

    try {
      const event = JSON.parse(request.body.toString("utf8"));
      if (event.event === "payment.captured") {
        const payment = event.payload?.payment?.entity;
        if (payment?.order_id && payment?.id) {
          recordCapturedPayment(db, payment.order_id, payment.id, payment.amount, payment.currency);
        }
      }
      return response.sendStatus(204);
    } catch (error) {
      return next(error);
    }
  });

  const standardJsonParser = express.json({ limit: "32kb" });
  const doubtJsonParser = express.json({ limit: "1.5mb" });
  app.use((request, response, next) => {
    const parser = request.method === "POST" && request.path === "/api/doubts"
      ? doubtJsonParser
      : standardJsonParser;
    return parser(request, response, next);
  });

  app.use((request, response, next) => {
    const token = readCookie(request, SESSION_COOKIE);
    if (!token) return next();

    const tokenHash = hashToken(token);
    const row = db.prepare(`
      SELECT users.id, users.name, users.email, users.role, sessions.expires_at
      FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ?
    `).get(tokenHash);

    if (!row) return next();
    if (row.expires_at <= Date.now()) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
      return next();
    }

    request.user = safeUser(row);
    request.sessionTokenHash = tokenHash;
    return next();
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many sign-in attempts. Please try again in a few minutes." }
  });

  app.get("/api/health", (request, response) => response.json({ ok: true }));

  function requireUser(request, response, next) {
    if (!request.user) return response.status(401).json({ error: "Sign in to continue." });
    return next();
  }

  function requireAdmin(request, response, next) {
    if (!request.user) return response.status(401).json({ error: "Sign in to continue." });
    if (request.user.role !== "admin") return response.status(403).json({ error: "Administrators only." });
    return next();
  }

  function setSessionCookie(response, token) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_LIFETIME_SECONDS}${secure}`
    );
  }

  function issueSession(userId, response) {
    const token = crypto.randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + SESSION_LIFETIME_SECONDS * 1000;
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .run(hashToken(token), userId, expiresAt);
    setSessionCookie(response, token);
  }

  app.get("/api/config", (request, response) => {
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    const paymentsEnabled = Boolean(keyId && process.env.RAZORPAY_KEY_SECRET);
    response.json({ paymentsEnabled, razorpayKeyId: paymentsEnabled ? keyId : null });
  });

  app.get("/api/categories", (request, response) => {
    response.json({ categories });
  });

  app.get("/api/demo-classes", (request, response) => {
    response.json({ demoClasses });
  });

  app.get("/api/media-library", (request, response) => {
    response.json(mediaLibrary);
  });

  const doubtSubmissionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many doubt submissions. Please try again later." }
  });

  app.get("/api/doubts", requireUser, (request, response) => {
    response.set("Cache-Control", "private, no-store");
    const rows = request.user.role === "admin"
      ? db.prepare(`
        SELECT doubts.id, doubts.user_id, doubts.topic, doubts.question, doubts.status,
          doubts.created_at, doubts.updated_at, doubts.image_mime_type IS NOT NULL AS has_image,
          users.name AS author_name
        FROM doubts JOIN users ON users.id = doubts.user_id
        ORDER BY doubts.created_at DESC
      `).all()
      : db.prepare(`
        SELECT doubts.id, doubts.user_id, doubts.topic, doubts.question, doubts.status,
          doubts.created_at, doubts.updated_at, doubts.image_mime_type IS NOT NULL AS has_image,
          users.name AS author_name
        FROM doubts JOIN users ON users.id = doubts.user_id
        WHERE doubts.status = 'answered' OR doubts.user_id = ?
        ORDER BY doubts.created_at DESC
      `).all(request.user.id);
    if (rows.length === 0) return response.json({ doubts: [] });

    const placeholders = rows.map(() => "?").join(", ");
    const replies = db.prepare(`
      SELECT doubt_replies.id, doubt_replies.doubt_id, doubt_replies.user_id,
        doubt_replies.message, doubt_replies.created_at, users.name AS author_name, users.role AS author_role
      FROM doubt_replies JOIN users ON users.id = doubt_replies.user_id
      WHERE doubt_replies.doubt_id IN (${placeholders})
      ORDER BY doubt_replies.created_at, doubt_replies.id
    `).all(...rows.map((row) => row.id));
    const repliesByDoubt = new Map();
    for (const reply of replies) {
      const list = repliesByDoubt.get(reply.doubt_id) || [];
      list.push({
        id: reply.id,
        message: reply.message,
        createdAt: reply.created_at,
        isOfficial: reply.author_role === "admin",
        authorName: request.user.role === "admin" ? reply.author_name : null
      });
      repliesByDoubt.set(reply.doubt_id, list);
    }

    return response.json({
      doubts: rows.map((row) => ({
        id: row.id,
        topic: row.topic,
        question: row.question,
        status: row.status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        isMine: row.user_id === request.user.id,
        authorName: request.user.role === "admin" || row.user_id === request.user.id ? row.author_name : null,
        imageUrl: row.has_image ? `/api/doubts/${row.id}/image` : null,
        replies: repliesByDoubt.get(row.id) || []
      }))
    });
  });

  app.post("/api/doubts", requireUser, doubtSubmissionLimiter, (request, response) => {
    const body = request.body || {};
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    const question = typeof body.question === "string" ? body.question.trim() : "";
    if (topic.length < 2 || topic.length > 80) {
      return response.status(400).json({ error: "Enter a topic between 2 and 80 characters." });
    }
    if (question.length < 10 || question.length > 3000) {
      return response.status(400).json({ error: "Enter a question between 10 and 3000 characters." });
    }
    const image = body.imageDataUrl === undefined ? null : decodeDoubtImage(body.imageDataUrl);
    if (body.imageDataUrl !== undefined && !image) {
      return response.status(400).json({ error: "The image must be a valid PNG, JPEG, or WebP no larger than 1 MB." });
    }

    const now = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO doubts (user_id, topic, question, status, created_at, updated_at, image_mime_type, image_data)
      VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)
    `).run(
      request.user.id,
      topic,
      question,
      now,
      now,
      image?.mimeType || null,
      image?.data || null
    );
    return response.status(201).json({ id: result.lastInsertRowid });
  });

  app.get("/api/doubts/:doubtId/image", requireUser, (request, response) => {
    const doubtId = Number(request.params.doubtId);
    if (!Number.isSafeInteger(doubtId) || doubtId < 1) {
      return response.status(404).json({ error: "Doubt not found." });
    }
    const doubt = db.prepare("SELECT * FROM doubts WHERE id = ?").get(doubtId);
    const canRead = doubt && (
      request.user.role === "admin" ||
      doubt.user_id === request.user.id ||
      doubt.status === "answered"
    );
    if (!canRead || !doubt.image_data) {
      return response.status(404).json({ error: "Doubt not found." });
    }
    response.set("Cache-Control", "private, no-store");
    response.set("X-Content-Type-Options", "nosniff");
    return response.type(doubt.image_mime_type).send(doubt.image_data);
  });

  app.post("/api/doubts/:doubtId/replies", requireAdmin, (request, response) => {
    const doubtId = Number(request.params.doubtId);
    const message = typeof request.body?.message === "string" ? request.body.message.trim() : "";
    if (!Number.isSafeInteger(doubtId) || doubtId < 1) {
      return response.status(404).json({ error: "Doubt not found." });
    }
    if (message.length < 2 || message.length > 5000) {
      return response.status(400).json({ error: "Enter a reply between 2 and 5000 characters." });
    }
    const doubt = db.prepare("SELECT id FROM doubts WHERE id = ?").get(doubtId);
    if (!doubt) return response.status(404).json({ error: "Doubt not found." });

    const now = new Date().toISOString();
    const saveReply = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO doubt_replies (doubt_id, user_id, message, created_at) VALUES (?, ?, ?, ?)
      `).run(doubtId, request.user.id, message, now);
      db.prepare("UPDATE doubts SET status = 'answered', updated_at = ? WHERE id = ?").run(now, doubtId);
      return result.lastInsertRowid;
    });
    return response.status(201).json({ id: saveReply() });
  });

  app.patch("/api/doubts/:doubtId", requireAdmin, (request, response) => {
    const doubtId = Number(request.params.doubtId);
    const status = request.body?.status;
    if (!Number.isSafeInteger(doubtId) || doubtId < 1) {
      return response.status(404).json({ error: "Doubt not found." });
    }
    if (status !== "pending" && status !== "answered") {
      return response.status(400).json({ error: "Choose a valid doubt status." });
    }
    const doubt = db.prepare("SELECT id FROM doubts WHERE id = ?").get(doubtId);
    if (!doubt) return response.status(404).json({ error: "Doubt not found." });
    if (
      status === "answered" &&
      !db.prepare("SELECT 1 FROM doubt_replies WHERE doubt_id = ? LIMIT 1").get(doubtId)
    ) {
      return response.status(409).json({ error: "Add an admin reply before marking this doubt answered." });
    }
    db.prepare("UPDATE doubts SET status = ?, updated_at = ? WHERE id = ?")
      .run(status, new Date().toISOString(), doubtId);
    return response.json({ ok: true });
  });

  app.get("/api/courses", (request, response) => {
    const query = String(request.query.q || "").trim().toLowerCase();
    const category = String(request.query.category || "").trim();
    const results = courses.filter((course) => {
      const matchesQuery = !query || [
        course.title, course.subtitle, course.category, course.level
      ].some((value) => value.toLowerCase().includes(query));
      const matchesCategory = !category || category === "All" || course.category === category;
      return matchesQuery && matchesCategory;
    });

    const enrolledIds = request.user
      ? new Set(getActiveEnrollments(db, request.user.id).map((row) => row.course_id))
      : new Set();
    response.json({ courses: results.map((course) => ({ ...toPublicCourse(course), enrolled: enrolledIds.has(course.id) })) });
  });

  app.post("/api/auth/register", authLimiter, async (request, response, next) => {
    try {
      const body = request.body || {};
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";

      if (name.length < 2 || name.length > 80) {
        return response.status(400).json({ error: "Name must be between 2 and 80 characters." });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
        return response.status(400).json({ error: "Enter a valid email address." });
      }
      if (password.length < 8 || password.length > 72) {
        return response.status(400).json({ error: "Password must be between 8 and 72 characters." });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const createdAt = new Date().toISOString();
      let result;
      try {
        result = db.prepare("INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)")
          .run(name, email, passwordHash, createdAt);
      } catch (error) {
        if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
          return response.status(409).json({ error: "An account with that email already exists." });
        }
        throw error;
      }

      issueSession(result.lastInsertRowid, response);
      return response.status(201).json({
        user: safeUser({ id: result.lastInsertRowid, name, email, role: "student" })
      });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/auth/login", authLimiter, async (request, response, next) => {
    try {
      const body = request.body || {};
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";
      const user = db.prepare("SELECT id, name, email, password_hash, role FROM users WHERE email = ?").get(email);
      const valid = user ? await bcrypt.compare(password, user.password_hash) : false;
      if (!valid) return response.status(401).json({ error: "Email or password is incorrect." });

      issueSession(user.id, response);
      return response.json({ user: safeUser(user) });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/auth/logout", (request, response) => {
    if (request.sessionTokenHash) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(request.sessionTokenHash);
    }
    response.setHeader("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    return response.json({ ok: true });
  });

  app.get("/api/me", (request, response) => {
    if (!request.user) return response.json({ user: null, courses: [] });
    const enrolled = getActiveEnrollments(db, request.user.id);
    const enrolledIds = new Set(enrolled.map((row) => row.course_id));
    const progressRows = db.prepare("SELECT lesson_id FROM lesson_progress WHERE user_id = ?").all(request.user.id);
    const completed = new Set(progressRows.map((row) => row.lesson_id));
    const myCourses = courses.filter((course) => enrolledIds.has(course.id)).map((course) => ({
      ...toPublicCourse(course),
      completedLessons: course.lessons.filter((lesson) => completed.has(lesson.id)).length
    }));
    return response.json({ user: request.user, courses: myCourses });
  });

  app.get("/api/courses/:courseId/lessons", requireUser, (request, response) => {
    const course = findCourse(request.params.courseId);
    if (!course) return response.status(404).json({ error: "Course not found." });
    if (!hasActiveEnrollment(db, request.user.id, course.id)) {
      return response.status(403).json({ error: "Purchase this course to access its lessons." });
    }

    const completed = new Set(db.prepare("SELECT lesson_id FROM lesson_progress WHERE user_id = ?")
      .all(request.user.id).map((row) => row.lesson_id));
    return response.json({
      course: toPublicCourse(course),
      lessons: course.lessons.map((lesson) => ({ ...lesson, completed: completed.has(lesson.id) }))
    });
  });

  app.post("/api/lessons/:lessonId/complete", requireUser, (request, response) => {
    const course = courses.find((item) => item.lessons.some((lesson) => lesson.id === request.params.lessonId));
    if (!course) return response.status(404).json({ error: "Lesson not found." });
    if (!hasActiveEnrollment(db, request.user.id, course.id)) {
      return response.status(403).json({ error: "Purchase this course to update lesson progress." });
    }

    db.prepare("INSERT OR IGNORE INTO lesson_progress (user_id, lesson_id, completed_at) VALUES (?, ?, ?)")
      .run(request.user.id, request.params.lessonId, new Date().toISOString());
    const total = course.lessons.length;
    const completed = db.prepare(`
      SELECT COUNT(*) AS count FROM lesson_progress
      WHERE user_id = ? AND lesson_id IN (${course.lessons.map(() => "?").join(",")})
    `).get(request.user.id, ...course.lessons.map((lesson) => lesson.id)).count;
    return response.json({ completed: true, completedLessons: completed, totalLessons: total });
  });

  app.post("/api/payments/order", requireUser, async (request, response, next) => {
    try {
      const course = findCourse(request.body?.courseId);
      if (!course) return response.status(404).json({ error: "Course not found." });
      if (hasActiveEnrollment(db, request.user.id, course.id)) {
        return response.status(409).json({ error: "You already have access to this course." });
      }

      const keyId = process.env.RAZORPAY_KEY_ID;
      const keySecret = process.env.RAZORPAY_KEY_SECRET;
      if (!keyId || !keySecret) {
        return response.status(503).json({ error: "Online checkout is not configured yet. Add Razorpay test keys to the server environment." });
      }

      const razorpay = options.razorpay || createRazorpayClient();
      if (!razorpay) return response.status(503).json({ error: "Razorpay checkout is unavailable." });
      const amountPaise = getEffectivePriceInr(course) * 100;
      const order = await razorpay.orders.create({
        amount: amountPaise,
        currency: "INR",
        receipt: `course_${course.id}_${request.user.id}_${Date.now()}`,
        notes: { courseId: course.id, userId: String(request.user.id) }
      });

      db.prepare(`
        INSERT INTO orders (gateway_order_id, user_id, course_id, amount_paise, status, created_at)
        VALUES (?, ?, ?, ?, 'pending', ?)
      `).run(order.id, request.user.id, course.id, amountPaise, new Date().toISOString());

      return response.status(201).json({
        orderId: order.id,
        amount: amountPaise,
        currency: "INR",
        keyId,
        course: { id: course.id, title: course.title }
      });
    } catch (error) {
      return next(error);
    }
  });

  app.post("/api/payments/verify", requireUser, async (request, response, next) => {
    try {
      const body = request.body || {};
      const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body;
      if (![orderId, paymentId, signature].every((value) => typeof value === "string" && value.length > 0)) {
        return response.status(400).json({ error: "Payment verification details are incomplete." });
      }
      const order = db.prepare("SELECT * FROM orders WHERE gateway_order_id = ? AND user_id = ?")
        .get(orderId, request.user.id);
      if (!order) return response.status(404).json({ error: "Payment order not found." });
      if (order.status === "paid") return response.json({ ok: true, courseId: order.course_id });
      if (!process.env.RAZORPAY_KEY_SECRET) {
        return response.status(503).json({ error: "Payment verification is not configured." });
      }

      const expectedSignature = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`).digest("hex");
      if (!signatureMatches(expectedSignature, signature)) {
        return response.status(400).json({ error: "Payment signature could not be verified." });
      }

      const razorpay = options.razorpay || createRazorpayClient();
      if (!razorpay) return response.status(503).json({ error: "Razorpay verification is unavailable." });
      const payment = await razorpay.payments.fetch(paymentId);
      if (
        payment.order_id !== orderId ||
        payment.status !== "captured" ||
        payment.amount !== order.amount_paise ||
        payment.currency !== "INR"
      ) {
        return response.status(400).json({ error: "Payment has not been captured for this course order." });
      }

      const recorded = recordCapturedPayment(db, orderId, paymentId, payment.amount, payment.currency);
      if (!recorded) return response.status(400).json({ error: "Payment details do not match the course order." });
      return response.json({ ok: true, courseId: order.course_id });
    } catch (error) {
      return next(error);
    }
  });

  app.use("/media-library/videos", express.static(path.join(__dirname, "assets", "videso"), { index: false }));
  app.use("/media-library/audio", express.static(path.join(__dirname, "assets", "auidos"), { index: false }));
  app.use("/media-library/pdfs", express.static(path.join(__dirname, "assets", "books-pdf"), { index: false }));
  app.use(express.static(path.join(__dirname, "public"), { index: "index.html" }));
  app.use("/api", (request, response) => response.status(404).json({ error: "API endpoint not found." }));
  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.type === "entity.too.large") {
      return response.status(413).json({ error: "The doubt request is too large." });
    }
    console.error("Request failed:", error);
    return response.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}

function recordCapturedPayment(db, orderId, paymentId, amount, currency) {
  const order = db.prepare("SELECT * FROM orders WHERE gateway_order_id = ?").get(orderId);
  if (!order || order.amount_paise !== amount || currency !== "INR") return false;
  if (order.status === "paid") return order.payment_id === paymentId;
  const course = findCourse(order.course_id);
  if (!course) return false;
  const enrolledAt = new Date();
  const expiresAt = new Date(enrolledAt);
  expiresAt.setUTCDate(expiresAt.getUTCDate() + COURSE_VALIDITY_DAYS);

  const complete = db.transaction(() => {
    db.prepare("UPDATE orders SET status = 'paid', payment_id = ? WHERE gateway_order_id = ? AND status = 'pending'")
      .run(paymentId, orderId);
    db.prepare(`
      INSERT INTO enrollments (user_id, course_id, payment_id, enrolled_at, expires_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, course_id) DO UPDATE SET
        payment_id = excluded.payment_id,
        enrolled_at = excluded.enrolled_at,
        expires_at = excluded.expires_at
    `).run(order.user_id, order.course_id, paymentId, enrolledAt.toISOString(), expiresAt.toISOString());
  });
  complete();
  return true;
}

if (require.main === module) {
  const app = createApp();
  const port = Number.parseInt(process.env.PORT || "3000", 10);
  const server = app.listen(port, () => {
    console.log(`LearnLoop is ready at http://localhost:${port}`);
  });
  const shutdown = () => server.close(() => {
    app.locals.close();
    process.exit(0);
  });
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

module.exports = { createApp, openDatabase, signatureMatches, recordCapturedPayment };
