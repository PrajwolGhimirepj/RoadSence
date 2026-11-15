const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export function validateCredentials(values) {
  const email = typeof values?.email === "string" ? values.email.trim().toLowerCase() : "";
  const password = typeof values?.password === "string" ? values.password : "";
  const errors = {};
  const localPart = email.split("@")[0];

  if (!email) {
    errors.email = "Email is required.";
  } else if (
    email.length > 254 || localPart.length > 64 ||
    !emailPattern.test(email) || localPart.startsWith(".") ||
    localPart.endsWith(".") || localPart.includes("..")
  ) {
    errors.email = "Please enter a valid email address.";
  } else if (!email.endsWith("@gmail.com")) {
    errors.email = "Email must use a @gmail.com address.";
  }

  if (!password.trim()) {
    errors.password = "Password is required.";
  } else if (password.length < 8) {
    errors.password = "Password must be at least 8 characters long.";
  } else if (new TextEncoder().encode(password).length > 72) {
    // bcrypt only uses the first 72 bytes of a password.
    errors.password = "Password is too long. Please use a shorter password.";
  }

  return { email, password, errors };
}
