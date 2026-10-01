import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";

import { callLogin, closeAuth, closeProfile } from "../../Redux/slices/ActionsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import "./Signup.css";
import { validateUser } from "../../../shared/schema.mjs";
import { register } from "../../../server/Reports/client/api.mjs";
import PasswordInput from "../PasswordInput";
import { rememberEmail } from "../rememberEmail";
import CloseButton from "../../Components/CloseButton/CloseButton";

const Signup = () => {
  const dispatch = useDispatch();
  const firstInput = useRef(null);
  const passwordInput = useRef(null);

  useEffect(() => {
    firstInput.current?.focus();
    const onKey = (event) => {
      if (event.key === "Escape") dispatch(closeAuth());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  useEffect(() => {
    dispatch(closeProfile());
  }, [dispatch]);

  const [formData, setFormData] = useState({
    UserName: "",
    email: "",
    password: "",
  });

  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState({});
  const [messageType, setMessageType] = useState("error");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setErrors((previous) => ({ ...previous, [name]: "" }));
    setMessage("");

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSubmitting) return;
    setMessage("");
    const { value, errors: schemaErrors } = validateUser({ UserName: formData.UserName, Email: formData.email, Password: formData.password }, { registration: true });
    const fieldErrors = { ...(schemaErrors.UserName ? { UserName: schemaErrors.UserName } : {}), ...(schemaErrors.Email ? { email: schemaErrors.Email } : {}), ...(schemaErrors.Password ? { password: schemaErrors.Password } : {}) };
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) {
      e.currentTarget.elements.namedItem(Object.keys(fieldErrors)[0])?.focus();
      return;
    }
    setIsSubmitting(true);

    try {
      const data = await register(value);

      const token = data?.token;
      const userInfo = data.user;

      if (token && typeof token === "string") {
        localStorage.setItem("token", token);
      }

      if (userInfo) {
        dispatch(setUserinfo(userInfo));
        localStorage.setItem("userinfo", JSON.stringify(userInfo));
      }

      rememberEmail(value.Email);
      setMessage(data.message || "Registration successful");
      setMessageType("success");

      dispatch(closeAuth());
      setFormData({
        UserName: "",
        email: "",
        password: "",
      });
      dispatch(
        setNotification({
          message: data.message || "Registration successful",
          type: "success",
        }),
      );
    } catch (err) {
      setErrors({ UserName: err.errors?.UserName, email: err.errors?.Email, password: err.errors?.Password });
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setMessage(message);
      setMessageType("error");
      dispatch(setNotification({ message, type: "error" }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="signup-overlay font" onMouseDown={(event) => {
        if (event.target === event.currentTarget) dispatch(closeAuth());
      }}>
        <div className="display-image-card">
        </div>
        <div className="signup-panel" role="dialog" aria-modal="true" aria-label="Signup">
          <CloseButton label="Close signup" onClick={() => dispatch(closeAuth())} />
          <div className="signup-card">
            <h1 className="signup-title font">SignUp</h1>

            <form onSubmit={handleSubmit} noValidate>
              <input ref={firstInput} className="signup-input" name="UserName" aria-label="User name" autoComplete="username"
                placeholder="User name" value={formData.UserName} maxLength={100} required
                aria-invalid={Boolean(errors.UserName)} aria-describedby={errors.UserName ? "signup-name-error" : undefined} onChange={handleChange} />
              {errors.UserName && <p id="signup-name-error" className="signup-field-error" role="alert">{errors.UserName}</p>}
              <input
                className="signup-input"
                type="email"
                name="email"
                aria-label="Email address"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "signup-email-error" : undefined}
                placeholder="Email Address"
                value={formData.email}
                onChange={handleChange}
                required
              />
              {errors.email && <p id="signup-email-error" className="signup-field-error" role="alert">{errors.email}</p>}

              <PasswordInput
                ref={passwordInput}
                name="password"
                aria-label="Password"
                autoComplete="new-password"
                minLength={8}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "signup-password-hint signup-password-error" : "signup-password-hint"}
                placeholder="Password"
                value={formData.password}
                onChange={handleChange}
                required
              />
              {errors.password && <p id="signup-password-error" className="signup-field-error" role="alert">{errors.password}</p>}
              <p id="signup-password-hint" className="signup-password-hint">Use at least 8 characters.</p>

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
                  {isSubmitting ? "Signingup..." : "Signup"}
                </button>
              </div>
            </form>
            {message && <p className={`signup-message${messageType === "error" ? " signup-message-error" : ""}`} role={messageType === "error" ? "alert" : "status"}>{message}</p>}
            <p className="signup-notice">
              Only a Road Sence account holder is allowed to report a problem.
              This helps protect the integrity of submitted reports.
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

export default Signup;
