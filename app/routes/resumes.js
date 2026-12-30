const express = require("express");
const multer = require("multer");
const fs = require("fs");
const { getDB } = require("../database/db");
const { uploadDir, storeResume, readResume, deleteResumeFile } = require("../lib/files");
const { analyzeResume } = require("../lib/resumeAnalyzer");
const { asyncHandler, UserError } = require("../lib/errors");
const { rateLimitMiddleware } = require("../lib/security");

const router = express.Router();
const uploadLimit = rateLimitMiddleware(20, 60 * 60 * 1000);
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir()),
    filename: (req, file, cb) => cb(null, require("crypto").randomBytes(16).toString("hex")),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    file.mimetype === "application/pdf" ? cb(null, true) : cb(new UserError("Choose a PDF file")),
});

const LIST = `id, file_name, file_size, uploaded_at, is_primary, ai_score_overall, ai_score_academic, ai_score_skills,
              ai_score_presentation, ai_feedback_summary, analysis_status`;
const find = (req) => getDB().prepare("SELECT * FROM resumes WHERE id = ? AND user_id = ?").get(Number(req.params.id), req.user.id);

router.get("/", (req, res) => {
  const resumes = getDB().prepare(`SELECT ${LIST} FROM resumes WHERE user_id = ? ORDER BY uploaded_at DESC, id DESC`).all(req.user.id);
  return res.json({ ok: true, resumes });
});

// The review is finished before replying: a serverless host may stop work the
// moment a reply is sent.
router.post("/upload", uploadLimit, upload.single("file"), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a PDF file" });
  const db = getDB();
  let storageId;
  try {
    storageId = await storeResume(req.file);
  } catch (err) {
    fs.rmSync(req.file.path, { force: true });
    throw err;
  }
  const first = !db.prepare("SELECT 1 FROM resumes WHERE user_id = ?").get(req.user.id);
  const name = Buffer.from(req.file.originalname, "latin1").toString("utf8").slice(0, 200);
  const { lastInsertRowid } = db
    .prepare("INSERT INTO resumes (user_id, file_name, storage_id, file_size, is_primary) VALUES (?, ?, ?, ?, ?)")
    .run(req.user.id, name, storageId, req.file.size, first ? 1 : 0);
  const result = await analyzeResume(req.user, Number(lastInsertRowid));
  return res.json({ ok: true, resumeId: Number(lastInsertRowid), status: result.status, message: result.message });
}));

router.get("/:id", (req, res) => {
  const row = find(req);
  if (!row) return res.status(404).json({ error: "Not found" });
  const { storage_id: hidden, ai_analysis: analysis, ...resume } = row;
  return res.json({ ok: true, resume: { ...resume, has_file: Boolean(hidden) }, ai: analysis ? JSON.parse(analysis) : null });
});

router.get("/:id/file", asyncHandler(async (req, res) => {
  const row = find(req);
  if (!row) return res.status(404).json({ error: "Not found" });
  const bytes = await readResume(row).catch((err) => {
    throw new UserError(err.message, 410);
  });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", "attachment; filename=\"resume.pdf\"");
  return res.send(bytes);
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  const row = find(req);
  if (!row) return res.status(404).json({ error: "Not found" });
  await deleteResumeFile(row);
  getDB().prepare("DELETE FROM resumes WHERE id = ?").run(row.id);
  return res.json({ ok: true });
}));

router.post("/:id/reanalyze", uploadLimit, asyncHandler(async (req, res) => {
  const result = await analyzeResume(req.user, Number(req.params.id));
  if (result.status === "failed") return res.status(422).json({ error: result.message });
  return res.json({ ok: true });
}));

router.put("/:id/primary", (req, res) => {
  const row = find(req);
  if (!row) return res.status(404).json({ error: "Not found" });
  getDB().prepare("UPDATE resumes SET is_primary = (id = ?) WHERE user_id = ?").run(row.id, req.user.id);
  return res.json({ ok: true });
});

module.exports = router;
