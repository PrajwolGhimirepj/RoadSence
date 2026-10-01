import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";

import { callLogin, closeAuth } from "../../Redux/slices/ActionsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import PasswordInput from "../PasswordInput";
import "./Signup.css";

const Signup = () => {
  const dispatch = useDispatch();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const emailRef = useRef(null);

  useEffect(() => {
    emailRef.current?.focus();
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

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setIsSubmitting(true);
    setMessage("");
    setIsError(false);

    const payload = { ...formData, email: formData.email.trim() };

    try {
      const response = await fetch("/api/register", {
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
          data = {
            error: "Invalid server response",
          };
        }
      }

      if (!response.ok) {
        throw new Error(data.error || "Registration failed");
      }

      const token = data?.token || responseText;
      const userInfo = data?.user || { email: data?.email || payload.email };

      if (token && typeof token === "string") {
        localStorage.setItem("token", token);
      }

      if (userInfo) {
        dispatch(setUserinfo(userInfo));
        localStorage.setItem("userinfo", JSON.stringify(userInfo));
      }

      // Pre-fill the login box with this email next time
      try {
        localStorage.setItem("rememberedEmail", payload.email);
      } catch {
        // storage unavailable, ignore
      }

      dispatch(
        setNotification({
          message: data.message || "Registration successful",
          type: "success",
        }),
      );

      // Registered and logged in, so close the popup
      dispatch(closeAuth());
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setMessage(message);
      setIsError(true);
      dispatch(setNotification({ message, type: "error" }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="signup-overlay font"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dispatch(closeAuth());
      }}
    >
      <div className="signup-card" role="dialog" aria-modal="true" aria-label="Create account">
        <button
          type="button"
          className="signup-close"
          aria-label="Close"
          title="Close"
          onClick={() => dispatch(closeAuth())}
        >
          ×
        </button>

        <h1 className="signup-title font">CREATE ACCOUNT</h1>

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
            name="password"
            placeholder="Password"
            autoComplete="new-password"
            value={formData.password}
            onChange={handleChange}
            required
          />

          <p className="signup-login-text">
            Already have an account?{" "}
            <button
              type="button"
              className="signup-login-link"
              onClick={() => dispatch(callLogin())}
            >
              Login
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
              {isSubmitting ? "Creating..." : "Create Account"}
            </button>
          </div>
        </form>
        {message && (
          <p className={`signup-message${isError ? " signup-error" : ""}`}>
            {message}
          </p>
        )}
        <p className="signup-notice">
          Only a Road Sence account holder is allowed to report a problem. This
          helps protect the integrity of submitted reports.
        </p>
      </div>
    </div>
  );
};

export default Signup;