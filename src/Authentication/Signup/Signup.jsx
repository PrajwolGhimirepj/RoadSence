import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";

import {
  callLogin,
  closeAuth,
  closeProfile,
} from "../../Redux/slices/ActionsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import "./Signup.css";
import { validateUser } from "../../../shared/schema.mjs";
import {
  register,
  requestSignupOtp,
} from "../../../server/Reports/client/api.mjs";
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
  const [challenge, setChallenge] = useState(null);
  const [otp, setOtp] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [retrySeconds, setRetrySeconds] = useState(0);
  const [registeredEmail, setRegisteredEmail] = useState(null);
  const accountExists = registeredEmail === formData.email.trim().toLowerCase();
  const otpInput = useRef(null);

  useEffect(() => {
    if (challenge) otpInput.current?.focus();
  }, [challenge]);

  useEffect(() => {
    if (!retryAt) return;
    const update = () =>
      setRetrySeconds(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  const startCooldown = (seconds) => {
    setRetryAt(Date.now() + seconds * 1000);
    setRetrySeconds(seconds);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setErrors((previous) => ({ ...previous, [name]: "" }));
    setMessage("");

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e, resend = false) => {
    e.preventDefault();

    if (
      isSubmitting ||
      accountExists ||
      ((!challenge || resend) && retrySeconds > 0)
    )
      return;
    setMessage("");
    const { value, errors: schemaErrors } = validateUser(
      {
        UserName: formData.UserName,
        Email: formData.email,
        Password: formData.password,
      },
      { registration: true },
    );
    const fieldErrors = {
      ...(schemaErrors.UserName ? { UserName: schemaErrors.UserName } : {}),
      ...(schemaErrors.Email ? { email: schemaErrors.Email } : {}),
      ...(schemaErrors.Password ? { password: schemaErrors.Password } : {}),
    };
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) {
      e.currentTarget.elements?.namedItem(Object.keys(fieldErrors)[0])?.focus();
      return;
    }
    if (challenge && !resend && !/^\d{6}$/.test(otp)) {
      setErrors({ OTP: "Enter the six-digit verification code." });
      otpInput.current?.focus();
      return;
    }
    setIsSubmitting(true);

    try {
      if (!challenge || resend) {
        const data = await requestSignupOtp(value);
        setChallenge(data.challenge_id);
        setOtp("");
        startCooldown(data.retry_after);
        setMessage(
          "Verification code sent. Check your inbox and spam folder. It expires in 10 minutes.",
        );
        setMessageType("success");
        return;
      }
      const data = await register({
        ...value,
        Challenge_ID: challenge,
        OTP: otp,
      });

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
      if (err.status === 409) {
        setRegisteredEmail(value.Email);
        setChallenge(null);
        setOtp("");
      }
      setErrors({
        UserName: err.errors?.UserName,
        email:
          err.status === 409
            ? "This email already has an account. Use Login below."
            : err.errors?.Email,
        password: err.errors?.Password,
        OTP: err.errors?.OTP,
      });
      if (err.retryAfter) startCooldown(err.retryAfter);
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
      <div
        className="signup-overlay font"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) dispatch(closeAuth());
        }}
      >
        <div className="display-image-card">
          <span className="auth-display-brand">RoadSense</span>
          <div className="auth-display-copy">
            <p className="auth-display-eyebrow">Make a difference</p>
            <h2 className="auth-display-title">
              Safer roads.<br />Together.
            </h2>
            <p className="auth-display-description">
              Join RoadSense to report road issues and track updates. A better
              journey for everyone starts with your first report.
            </p>
          </div>
          <p className="auth-display-footer">Spot it. Report it. Be part of the change.</p>
        </div>
        <div
          className="signup-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Signup"
        >
          <CloseButton
            label="Close signup"
            onClick={() => dispatch(closeAuth())}
          />
          <div className="signup-card">
            <h1 className="signup-title font">
              {challenge ? "Verify email" : "SignUp"}
            </h1>

            <form onSubmit={handleSubmit} noValidate>
              <fieldset
                className="signup-details"
                disabled={isSubmitting}
                hidden={Boolean(challenge)}
              >
                <input
                  ref={firstInput}
                  className="signup-input"
                  name="UserName"
                  aria-label="User name"
                  autoComplete="username"
                  placeholder="User name"
                  value={formData.UserName}
                  maxLength={100}
                  required
                  aria-invalid={Boolean(errors.UserName)}
                  aria-describedby={
                    errors.UserName ? "signup-name-error" : undefined
                  }
                  onChange={handleChange}
                />
                {errors.UserName && (
                  <p
                    id="signup-name-error"
                    className="signup-field-error"
                    role="alert"
                  >
                    {errors.UserName}
                  </p>
                )}
                <input
                  className="signup-input"
                  type="email"
                  name="email"
                  aria-label="Email address"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={
                    errors.email ? "signup-email-error" : undefined
                  }
                  placeholder="Email Address"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
                {errors.email && (
                  <p
                    id="signup-email-error"
                    className="signup-field-error"
                    role="alert"
                  >
                    {errors.email}
                  </p>
                )}

                <PasswordInput
                  ref={passwordInput}
                  name="password"
                  aria-label="Password"
                  autoComplete="new-password"
                  minLength={8}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password
                      ? "signup-password-hint signup-password-error"
                      : "signup-password-hint"
                  }
                  placeholder="Password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                />
                {errors.password && (
                  <p
                    id="signup-password-error"
                    className="signup-field-error"
                    role="alert"
                  >
                    {errors.password}
                  </p>
                )}
                <p id="signup-password-hint" className="signup-password-hint">
                  Use at least 8 characters.
                </p>
              </fieldset>

              {challenge && (
                <div>
                  <p className="signup-login-text">
                    Enter the code sent to{" "}
                    <strong>{formData.email.trim()}</strong>. Your account will
                    be created after verification.
                  </p>
                  <input
                    ref={otpInput}
                    className="signup-input"
                    name="OTP"
                    aria-label="Verification code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="Six-digit code"
                    value={otp}
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.OTP)}
                    aria-describedby={
                      errors.OTP ? "signup-otp-error" : undefined
                    }
                    onChange={(event) => {
                      setOtp(event.target.value.replace(/\D/g, ""));
                      setErrors({});
                      setMessage("");
                    }}
                  />
                  {errors.OTP && (
                    <p
                      id="signup-otp-error"
                      className="signup-field-error"
                      role="alert"
                    >
                      {errors.OTP}
                    </p>
                  )}
                  <div className="signup-otp-actions">
                    <button
                      type="button"
                      className="signup-login-link"
                      disabled={isSubmitting || retrySeconds > 0}
                      onClick={(event) => handleSubmit(event, true)}
                    >
                      {retrySeconds > 0
                        ? `Resend code in ${retrySeconds}s`
                        : "Resend code"}
                    </button>
                    <button
                      type="button"
                      className="signup-login-link"
                      disabled={isSubmitting}
                      onClick={() => {
                        setChallenge(null);
                        setOtp("");
                        setErrors({});
                        setMessage("");
                      }}
                    >
                      Change details
                    </button>
                  </div>
                </div>
              )}

              <p className="signup-login-text">
                Already have an account?{" "}
                <button
                  type="button"
                  className="signup-login-link"
                  onClick={() => {
                    if (accountExists)
                      rememberEmail(formData.email.trim().toLowerCase());
                    dispatch(callLogin());
                  }}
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
                  disabled={
                    isSubmitting ||
                    accountExists ||
                    (!challenge && retrySeconds > 0)
                  }
                >
                  {isSubmitting
                    ? "Please wait..."
                    : accountExists
                      ? "Email already registered"
                      : challenge
                        ? "Verify & create account"
                        : retrySeconds > 0
                          ? `Try again in ${retrySeconds}s`
                          : "Send verification code"}
                </button>
              </div>
            </form>
            {message && (
              <p
                className={`signup-message${messageType === "error" ? " signup-message-error" : ""}`}
                role={messageType === "error" ? "alert" : "status"}
              >
                {message}
              </p>
            )}
            <p className="signup-notice">
              Only a RoadSense account holder is allowed to report a problem.
              This helps protect the integrity of submitted reports.
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

export default Signup;
