const KEY = "rememberedEmail";

export function readRememberedEmail() {
  try { return localStorage.getItem(KEY) || ""; }
  catch { return ""; }
}

export function rememberEmail(email, remember = true) {
  try {
    if (remember) localStorage.setItem(KEY, email);
    else localStorage.removeItem(KEY);
  } catch { /* Remembering an email is optional when storage is unavailable. */ }
}
