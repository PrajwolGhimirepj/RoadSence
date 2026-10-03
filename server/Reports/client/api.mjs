// Provides browser API helpers using JSON fetch requests, bearer tokens and consistent response errors.
// Browser-only request layer. Never import database credentials or Node modules here.
// Send a JSON API request and return decoded data, preserving cancellation and structured errors.
async function request(path, { method = "GET", body, token, signal } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 204) return null;
  const data = await response
    .json()
    .catch(/* Preserve cancellation and translate malformed JSON into a response error. */ (error) => {
      if (error.name === "AbortError") throw error;
      throw new Error("Invalid server response");
    });
  if (!response.ok) {
    const error = new Error(data.error || "Request failed");
    error.status = response.status;
    error.errors = data.errors || {};
    error.retryAfter = Number(data.retry_after || response.headers.get("Retry-After")) || 0;
    throw error;
  }
  return data;
}
// Submit verified signup details to create an account.
export const register = (body) =>
  request("/register", { method: "POST", body });
// Request an emailed signup verification code through the API.
export const requestSignupOtp = (body) => request("/register/otp", { method: "POST", body });
// Submit login credentials and the selected account type.
export const login = (body) => request("/login", { method: "POST", body });
// Fetch the authenticated account profile with optional cancellation.
export const getProfile = (token, signal) =>
  request("/profile", { token, signal });
// Send editable profile fields to the authenticated profile endpoint.
export const updateProfile = (body, token) =>
  request("/profile", { method: "PUT", body, token });
// Fetch visible map reports and reject malformed non-list responses.
export const getReports = async (signal, token) => {
  const reports = await request("/reports", { signal, token });
  if (!Array.isArray(reports)) throw new Error("Invalid report list. Please retry.");
  return reports;
};
// Fetch the current account's reporting block and remaining wait.
export const getReportBlockStatus = (token, signal) => request("/reports/block-status", { token, signal });
// Fetch the authenticated owner's visible report history.
export const getMyReports = (token, signal) =>
  request("/reports/mine", { token, signal });
// Submit a new road report using the current session token.
export const createReport = (body, token) =>
  request("/reports", { method: "POST", body, token });
// Send edited report fields to the report update endpoint.
export const updateReport = (id, body, token) =>
  request(`/reports/${id}`, { method: "PUT", body, token });
// Fetch the personnel review queue using the current session token.
export const getPendingReports = (token, signal) => request("/reports/pending", { token, signal });
export const getVerifiedReports = (token, signal) => request("/reports/verified", { token, signal });
// Submit a staff review decision and the report revision.
export const reviewReport = (id, body, token) =>
  request(`/reports/${id}/status`, { method: "PATCH", body, token });
// Fetch the account list for the admin dashboard.
export const getUsers = (token, signal) => request("/admin/users", { token, signal });
// Request admin deletion of the selected eligible account.
export const deleteUser = (role, id, token) => request(`/admin/users/${role}/${id}`, { method: "DELETE", token });
// Upload a new data URL and return its hosted URL, or preserve an existing image link.
export async function persistImage(image, token, purpose = "report") {
  if (!image?.startsWith("data:")) return image || null;
  const data = await request("/images", {
    method: "POST",
    body: { image, purpose },
    token,
  });
  return data.Image_Link;
}

// Fetch the authorized report action history.
export const getReportHistory = (id, token, signal) => request(`/reports/${id}/actions`, { token, signal });
