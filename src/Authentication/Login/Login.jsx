import { useState } from "react";
import { useDispatch } from "react-redux";

import { callSignup, closeAuth } from "../../Redux/slices/ActionsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import "../Signup/Signup.css";

const Login = () => {
  const dispatch = useDispatch();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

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

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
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
      const userInfo = data?.user || { email: data?.email || formData.email };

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
      <div className="signup-card">
        <h1 className="signup-title font">LOGIN</h1>

        <form onSubmit={handleSubmit}>
          <input
            className="signup-input"
            type="email"
            name="email"
            placeholder="Email Address"
            value={formData.email}
            onChange={handleChange}
            required
          />

          <input
            className="signup-input"
            type="password"
            name="password"
            placeholder="Password"
            value={formData.password}
            onChange={handleChange}
            required
          />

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
        {message && <p className="signup-message">{message}</p>}
      </div>
    </div>
  );
};

export default Login;
