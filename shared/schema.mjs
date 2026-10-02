import { validateCredentials } from "./credentials.mjs";
export const CONDITIONS = ["Pothole", "Road Block", "Flooding", "Land Slide", "Construction", "Other"];
export function reportConditions(value) {
  return Array.isArray(value) ? value : typeof value === "string" ? value.split(",").map((item) => item.trim()) : [];
}
export const SEVERITIES = ["Low", "Moderate", "High"];
export function validImageLink(value) {
  if (value === null || value === undefined || value === "") return true;
  if (typeof value !== "string" || value.length > 2048) return false;
  if (/^\/api\/images\/[a-f0-9-]+\.(png|jpg|webp)$/.test(value)) return true;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
export function validateUser(values, { registration = false } = {}) {
  const credentials = validateCredentials({ email: values?.Email, password: registration ? values?.Password : "unused-password" });
  const errors = {};
  if (credentials.errors.email) errors.Email = credentials.errors.email;
  if (registration && credentials.errors.password) errors.Password = credentials.errors.password;
  const UserName = typeof values?.UserName === "string" ? values.UserName.trim() : "";
  if (!UserName || UserName.length > 100) errors.UserName = "User name must contain 1–100 characters.";
  if (!validImageLink(values?.Profile_Image)) errors.Profile_Image = "Enter a valid image URL.";
  return { value: { UserName, Email: credentials.email, ...(registration ? { Password: credentials.password } : {}), Profile_Image: values?.Profile_Image || null }, errors };
}
export function validateReport(values) {
  const errors = {};
  const value = {};
  for (const [field, limit] of [["Latitude", 90], ["Longitude", 180]]) {
    const raw = values?.[field];
    const number = typeof raw === "number" ? raw : NaN;
    if (!Number.isFinite(number) || Math.abs(number) > limit) errors[field] = `${field} must be a number between -${limit} and ${limit}.`;
    value[field] = number;
  }
  value.Description = typeof values?.Description === "string" ? values.Description.trim() : "";
  if (!value.Description || value.Description.length > 2000) errors.Description = "Describe the issue using 1–2000 characters.";
  value.Severity = values?.Severity;
  const conditions = reportConditions(values?.Condition_Type);
  value.Condition_Type = CONDITIONS.filter((condition) => conditions.includes(condition)).join(", ");
  value.Image_Link = values?.Image_Link || null;
  if (!SEVERITIES.includes(value.Severity)) errors.Severity = "Select a severity.";
  if (!conditions.length || conditions.length > CONDITIONS.length || conditions.some((condition) => !CONDITIONS.includes(condition))) errors.Condition_Type = "Select one or more valid condition types.";
  if (!validImageLink(values?.Image_Link)) errors.Image_Link = "Enter a valid image URL.";
  return { value, errors };
}
