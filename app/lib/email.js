const nodemailer = require("nodemailer");
const { baseUrl } = require("./config");

const emailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

async function sendMail(to, subject, text) {
  if (!emailConfigured()) throw new Error("Email is not configured (SMTP_HOST, SMTP_USER, SMTP_PASS)");
  const port = Number(process.env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transport.sendMail({ from: process.env.FROM_EMAIL || process.env.SMTP_USER, to, subject, text });
}

const link = (path, token) => `${baseUrl()}${path}?token=${encodeURIComponent(token)}`;

module.exports = {
  emailConfigured,
  sendVerification: (to, token) =>
    sendMail(to, "Confirm your email for Cairnway", `Confirm your email address:\n\n${link("/auth/verify-email", token)}\n\nThe link works for 24 hours.`),
  sendSignInLink: (to, token) =>
    sendMail(to, "Your Cairnway sign-in link", `Sign in to Cairnway:\n\n${link("/auth/magic-link/verify", token)}\n\nThe link works for 15 minutes. If you did not ask for it, ignore this email.`),
  sendPasswordReset: (to, token) =>
    sendMail(to, "Reset your Cairnway password", `Choose a new password:\n\n${link("/reset-password", token)}\n\nThe link works for one hour. If you did not ask for it, ignore this email.`),
  sendResumeReady: (to) =>
    sendMail(to, "Your resume review is ready", `Your resume review is ready:\n\n${baseUrl()}/resume`),
};
