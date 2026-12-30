/** Where uploaded resumes live: Cloudinary when configured, otherwise a private local folder. */
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const cloudinary = require("./cloudinary");
const { onVercel } = require("../database/db");
const { UserError } = require("./errors");

function uploadDir() {
  const dir = process.env.UPLOAD_DIR || (onVercel() ? path.join(os.tmpdir(), "cairnway-uploads") : path.join(__dirname, "..", "uploads"));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const receive = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir()),
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString("hex")),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fieldSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (file.mimetype === "application/pdf" ? cb(null, true) : cb(new UserError("Choose a PDF file"))),
}).single("file");
/** Puts one uploaded PDF in req.file, unless that has already happened. */
const resumeUpload = (req, res, next) => (req.file ? next() : receive(req, res, next));

/** Path of a local upload, or null if the name would escape the folder. */
function localPath(storageId) {
  if (!/^local:[A-Za-z0-9]+$/.test(storageId || "")) return null;
  return path.join(uploadDir(), storageId.slice(6));
}

async function storeResume(file) {
  if (cloudinary.configured()) {
    const saved = await cloudinary.uploadPrivate(file.path, "cairnway/resumes");
    fs.rmSync(file.path, { force: true });
    return `cloudinary:${saved.public_id}`;
  }
  return `local:${path.basename(file.path)}`;
}

/** The PDF's bytes, for reading back or analysing. */
async function readResume(resume) {
  const id = resume.storage_id || "";
  if (id.startsWith("cloudinary:")) {
    const response = await fetch(cloudinary.privateUrl(id.slice(11)), { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("The stored file could not be read");
    return Buffer.from(await response.arrayBuffer());
  }
  const file = localPath(id);
  if (!file || !fs.existsSync(file)) throw new Error("The uploaded file is no longer on this server. Upload it again.");
  return fs.readFileSync(file);
}

async function deleteResumeFile(resume) {
  const id = resume.storage_id || "";
  try {
    if (id.startsWith("cloudinary:")) await cloudinary.deletePrivate(id.slice(11));
    else if (localPath(id)) fs.rmSync(localPath(id), { force: true });
  } catch (err) {
    console.error("Could not delete a stored resume:", err.message);
  }
}

module.exports = { uploadDir, resumeUpload, storeResume, readResume, deleteResumeFile };
