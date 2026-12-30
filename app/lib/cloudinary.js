const { v2 } = require("cloudinary");

const configured = () =>
  Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

function client() {
  v2.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return v2;
}

// Resumes are "authenticated" raw files: their address alone does not open them.
const OPTIONS = { resource_type: "raw", type: "authenticated" };

module.exports = {
  configured,
  uploadPrivate: (file, folder) => client().uploader.upload(file, { ...OPTIONS, folder }),
  privateUrl: (id) => client().utils.private_download_url(id, "", { ...OPTIONS, expires_at: Math.floor(Date.now() / 1000) + 300 }),
  deletePrivate: (id) => client().uploader.destroy(id, OPTIONS),
};
