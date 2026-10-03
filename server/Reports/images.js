// Validates uploaded image bytes and size before sending them to Cloudinary; retains the legacy upload path.
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const cloudinary = require("cloudinary").v2;
// Keep serving images uploaded before the Cloudinary migration.
const uploadDirectory = path.join(__dirname, "./uploads");
// Validate image format, file signature, size and purpose, then upload it to Cloudinary.
async function uploadImage(req, res) {
  const purpose = req.body?.purpose ?? "report";
  if (!["profile", "report"].includes(purpose)) return res.status(400).json({ error: "Choose a profile or report image upload." });
  if (typeof req.body?.image !== "string") return res.status(400).json({ error: "Choose a JPEG, PNG or WebP image." });
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(req.body?.image || "");
  if (!match) return res.status(400).json({ error: "Choose a JPEG, PNG or WebP image." });
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > 5 * 1024 * 1024) return res.status(413).json({ error: "Images must be 5 MB or smaller." });
  const valid = match[1] === "jpeg" ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    : match[1] === "png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!valid) return res.status(400).json({ error: "Invalid image file." });
  const credentials = {
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME?.trim(),
    api_key: process.env.CLOUDINARY_API_KEY?.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET?.trim(),
  };
  if (Object.values(credentials).some(/* Detect a missing Cloudinary configuration value. */ (value) => !value)) {
    return res.status(503).json({ error: "Image uploads are not configured yet. Please contact the administrator." });
  }
  try {
    const result = await cloudinary.uploader.upload(req.body.image, {
      ...credentials,
      resource_type: "image",
      folder: `roadsence/${purpose === "profile" ? "profiles" : "reports"}`,
      public_id: randomUUID(),
      overwrite: false,
      allowed_formats: ["jpg", "jpeg", "png", "webp"],
      timeout: 60000,
    });
    return res.status(201).json({ Image_Link: result.secure_url, Public_ID: result.public_id });
  } catch {
    // Provider errors can contain request details; do not expose credentials.
    return res.status(502).json({ error: "Image upload failed. Please try again." });
  }
}
module.exports = { uploadImage, uploadDirectory };
