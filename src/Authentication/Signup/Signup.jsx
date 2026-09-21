import { useState } from "react";
import { useDispatch } from "react-redux";

import { callLogin, closeAuth } from "../../Redux/slices/ActionsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import { setUserinfo } from "../../Redux/slices/auth/authSlice";
import "./Signup.css";

const Signup = () => {
  const dispatch = useDispatch();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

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

    try {
      const response = await fetch("/api/register", {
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
          data = {
            error: "Invalid server response",
          };
        }
      }

      if (!response.ok) {
        throw new Error(data.error || "Registration failed");
      }

      const token = data?.token || responseText;
      const userInfo = data?.user || { email: data?.email || formData.email };

      if (token && typeof token === "string") {
        localStorage.setItem("token", token);
      }

      if (userInfo) {
        dispatch(setUserinfo(userInfo));
        localStorage.setItem("userinfo", JSON.stringify(userInfo));
      }

      setMessage(data.message || "Registration successful");

      setFormData({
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
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setMessage(message);
      dispatch(setNotification({ message, type: "error" }));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="signup-overlay font">
      <div className="signup-card">
        <h1 className="signup-title font">CREATE ACCOUNT</h1>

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
              {isSubmitting ? "Cancelling..." : "Cancel"}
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
        {message && <p className="signup-message">{message}</p>}
        <p className="signup-notice">
          Only a Road Sence account holder is allowed to report a problem. This
          helps protect the integrity of submitted reports.
        </p>
      </div>
    </div>
  );
};

export default Signup;
