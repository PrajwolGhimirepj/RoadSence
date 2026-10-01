import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";

import { callSignup, closeAuth, closeProfile } from "../../Redux/slices/ActionsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import "../Signup/Signup.css";
import { validateCredentials } from "../../../shared/credentials.mjs";
import { login } from "../../../server/Reports/client/api.mjs";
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
  const [accountType, setAccountType] = useState("citizen");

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
      const data = await login({ Email: email, Password: password, AccountType: accountType });

      const token = data?.token;
      const userInfo = data.user;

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
      setErrors({ UserName: err.errors?.UserName, email: err.errors?.Email, password: err.errors?.Password });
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

            <fieldset className="login-account-types" disabled={isSubmitting}>
              <legend>Account type</legend>
              {[ ["admin", "Login as admin"], ["personnel", "Login as personnel"] ].map(([type, label]) => (
                <label key={type}>
                  <input
                    type="checkbox"
                    checked={accountType === type}
                    onChange={(event) => {
                      setAccountType(event.target.checked ? type : "citizen");
                      setMessage("");
                    }}
                  />
                  {label}
                </label>
              ))}
              <p>Leave both unchecked to log in as a regular user.</p>
            </fieldset>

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
