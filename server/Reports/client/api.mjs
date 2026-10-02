// Browser-only request layer. Never import database credentials or Node modules here.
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
    .catch((error) => {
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
export const register = (body) =>
  request("/register", { method: "POST", body });
export const requestSignupOtp = (body) => request("/register/otp", { method: "POST", body });
export const login = (body) => request("/login", { method: "POST", body });
export const getProfile = (token, signal) =>
  request("/profile", { token, signal });
export const updateProfile = (body, token) =>
  request("/profile", { method: "PUT", body, token });
export const getReports = async (signal, token) => {
  const reports = await request("/reports", { signal, token });
  if (!Array.isArray(reports)) throw new Error("Invalid report list. Please retry.");
  return reports;
};
export const getReportBlockStatus = (token, signal) => request("/reports/block-status", { token, signal });
export const getMyReports = (token, signal) =>
  request("/reports/mine", { token, signal });
export const createReport = (body, token) =>
  request("/reports", { method: "POST", body, token });
export const updateReport = (id, body, token) =>
  request(`/reports/${id}`, { method: "PUT", body, token });
export const deleteReport = (id, token) =>
  request(`/reports/${id}`, { method: "DELETE", token });
export const getPendingReports = (token, signal) => request("/reports/pending", { token, signal });
export const reviewReport = (id, body, token) =>
  request(`/reports/${id}/status`, { method: "PATCH", body, token });
export const getUsers = (token, signal) => request("/admin/users", { token, signal });
export const deleteUser = (id, token) => request(`/admin/users/${id}`, { method: "DELETE", token });
export async function persistImage(image, token, purpose = "report") {
  if (!image?.startsWith("data:")) return image || null;
  const data = await request("/images", {
    method: "POST",
    body: { image, purpose },
    token,
  });
  return data.Image_Link;
}
