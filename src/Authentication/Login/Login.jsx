import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";

import { callSignup, closeAuth } from "../../Redux/slices/ActionsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import PasswordInput from "../PasswordInput";
import "../Signup/Signup.css";

// Only the email is remembered. The password is never stored by the app;
// the browser's own password manager handles that via the autocomplete
// attributes below.
const REMEMBER_KEY = "rememberedEmail";

const readRememberedEmail = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) || "";
  } catch {
    return "";
  }
};

const Login = () => {
  const dispatch = useDispatch();

  const [formData, setFormData] = useState(() => ({
    email: readRememberedEmail(),
    password: "",
  }));
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  // Focus: straight to the password when the email was remembered
  useEffect(() => {
    if (formData.email) passwordRef.current?.focus();
    else emailRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Escape closes the popup
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") dispatch(closeAuth());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage("");

    const payload = { ...formData, email: formData.email.trim() };

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const responseText = await response.text();
      let data = {};

      if (responseText) {
        try {
          data = JSON.parse(responseText);
        } catch {
          data = { error: "Invalid server response" };
        }
      }

      if (!response.ok) {
        throw new Error(data.error || "Login failed");
      }

      const token = data?.token;
      const userInfo = data?.user || { email: data?.email || payload.email };

      if (token) {
        localStorage.setItem("token", token);
      }

      // Remember (or forget) the email for next time
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, payload.email);
        else localStorage.removeItem(REMEMBER_KEY);
      } catch {
        // storage unavailable, ignore
      }

      dispatch(setUserinfo(userInfo));
      localStorage.setItem("userinfo", JSON.stringify(userInfo));
      dispatch(
        setNotification({
          message: data.message || "Login successful",
          type: "success",
        }),
      );
      dispatch(closeAuth());
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Something went wrong";
      setMessage(errorMessage);
      setFormData((previous) => ({ ...previous, password: "" }));
      passwordRef.current?.focus();
      dispatch(setNotification({ message: errorMessage, type: "error" }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="signup-overlay font"
      onMouseDown={(e) => {
        // click on the blurred backdrop closes the popup
        if (e.target === e.currentTarget) dispatch(closeAuth());
      }}
    >
      <div className="signup-card" role="dialog" aria-modal="true" aria-label="Login">
        <button
          type="button"
          className="signup-close"
          aria-label="Close"
          title="Close"
          onClick={() => dispatch(closeAuth())}
        >
          ×
        </button>

        <h1 className="signup-title font">LOGIN</h1>

        <form onSubmit={handleSubmit}>
          <input
            ref={emailRef}
            className="signup-input"
            type="email"
            name="email"
            placeholder="Email Address"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={formData.email}
            onChange={handleChange}
            required
          />

          <PasswordInput
            ref={passwordRef}
            name="password"
            placeholder="Password"
            autoComplete="current-password"
            value={formData.password}
            onChange={handleChange}
            required
          />

          <label className="signup-remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Remember my email
          </label>

          <p className="signup-login-text">
            Need an account?{" "}
            <button
              type="button"
              className="signup-login-link"
              onClick={() => dispatch(callSignup())}
            >
              Sign up
            </button>
          </p>

          <div className="signup-actions">
            <button
              type="button"
              className="signup-btn signup-btn-cancel"
              onClick={() => dispatch(closeAuth())}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="signup-btn signup-btn-submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Logging in..." : "Login"}
            </button>
          </div>
        </form>
        {message && <p className="signup-message signup-error">{message}</p>}
      </div>
    </div>
  );
};

export default Login;