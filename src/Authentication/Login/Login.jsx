import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";

import { callSignup, closeAuth, closeProfile } from "../../Redux/slices/ActionsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import "../Signup/Signup.css";
import { validateCredentials } from "../../../shared/credentials.mjs";
import CloseButton from "../../Components/CloseButton/CloseButton";

const Login = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(closeProfile());
  }, [dispatch]);

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setErrors((previous) => ({ ...previous, [name]: "" }));
    setMessage("");

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setMessage("");
    const { email, password, errors: fieldErrors } = validateCredentials(formData);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) {
      e.currentTarget.elements.namedItem(Object.keys(fieldErrors)[0])?.focus();
      return;
    }
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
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
        setErrors(data.errors || {});
        throw new Error(data.error || "Login failed");
      }

      const token = data?.token;
      const userInfo = data?.user || { email: data?.email || email };

      if (token) {
        localStorage.setItem("token", token);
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
      dispatch(setNotification({ message: errorMessage, type: "error" }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="signup-overlay font">
      <div className="display-image-card">
        <img src="" alt="" />
      </div>
      <div className="signup-panel">
        <CloseButton label="Close login" onClick={() => dispatch(closeAuth())} />
        <div className="signup-card">
          <h1 className="signup-title font">LOGIN</h1>

          <form onSubmit={handleSubmit} noValidate>
            <input
              className="signup-input"
              type="email"
              name="email"
              aria-label="Email address"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              placeholder="Email Address"
              value={formData.email}
              onChange={handleChange}
              required
            />
            {errors.email && <p id="login-email-error" className="signup-field-error" role="alert">{errors.email}</p>}

            <input
              className="signup-input"
              type="password"
              name="password"
              aria-label="Password"
              autoComplete="current-password"
              minLength={8}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "login-password-error" : undefined}
              placeholder="Password"
              value={formData.password}
              onChange={handleChange}
              required
            />
            {errors.password && <p id="login-password-error" className="signup-field-error" role="alert">{errors.password}</p>}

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
          {message && <p className="signup-message signup-message-error" role="alert">{message}</p>}
        </div>
      </div>
    </div>
  );
};

export default Login;
