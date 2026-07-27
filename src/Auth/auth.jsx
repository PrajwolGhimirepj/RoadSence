import React, { useState } from "react";
import { useDispatch } from "react-redux";
import { setAuthPopup,setRenderAuth,setUserinfo } from "../Redux/features/auth/authSlice";
import "./auth.css";

function Auth({ authType = "Signup" }) {
  const dispatch = useDispatch();
  const isLogin = authType === "Login";
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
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
          console.log("response inserted data",data);
      
        } catch {
          data = { error: "Invalid server response" };
        }
      }

      if (!response.ok) {
        throw new Error(data.error || "Registration failed");
      }

      setMessage(data.message || "Registration successful");
      setFormData({ email: "", password: "" });
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Something went wrong";
      setMessage(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };


  
  const handelFromClose = () => {
    dispatch(setAuthPopup(""));
  };

  return (
    <div className="auth-wrapper font ">
      <div className="auth-card">
        <div className="auth-header">
          <h1 className="auth-title font">{isLogin ? "LOGIN" : "SIGNUP"}</h1>

        </div>

        <form onSubmit={handleSubmit}>
          <input
            type="email"
            name="email"
            className="auth-input"
            placeholder="Email"
            value={formData.email}
            onChange={handleChange}
          />

          <input
            type="password"
            name="password"
            className="auth-input"
            placeholder="Password"
            value={formData.password}
            onChange={handleChange}
          />

          <p className="auth-login-text">
            {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
            <span className="auth-login-link">{isLogin ? "Signup" : "Login"}</span>
          </p>

          <div className="auth-actions">
          <button
              className="auth-btn auth-btn-cancel "
              type="button"
              onClick={()=>dispatch(setRenderAuth())}
            >
              {isSubmitting ? "Cancle..." : "Cancle"}
            </button>
            <button
              className="auth-btn auth-btn-submit"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Submitting..." : "Submit"}
            </button>
          </div>

          {message ? <p className="auth-message">{message}</p> : null}
        </form>

        <p className="auth-notice">
          Only a road Sence account holder is allowed to report a problem. This
          is to protect to intregrity of reports.
        </p>
      </div>
    </div>
  );
}

export default Auth;
