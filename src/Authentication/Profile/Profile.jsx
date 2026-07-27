import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";

import "./Profile.css";
import defimg from "./Assets/Default.jpg";

const Profile = () => {
  const userinfo = useSelector((state) => state.auth.userinfo);

  const [showPreview, setShowPreview] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(true);

  const [userForm, setUserForm] = useState({
    name: "Jinx",
    email: "defaultemail@gmail.com",
    image: "",
  });

  const getUserInfo = async () => {
    if (!localStorage.getItem("token")) {
      setIsLoggedIn(false);
      return;
    }

    const Stringtoken = localStorage.getItem("token");
    const token = JSON.parse(Stringtoken);

    console.log("LocalStorageToken", token.token);
    try {
      const response = await fetch("/api/profile", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token.token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        console.log(data.message);
        return;
      }

      setUserForm({
        name: data.email,
        email: data.email,
        image: data.image,
      });
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    getUserInfo();
  }, []);

  if (!isLoggedIn) {
    return <div className="user-container font">Not logged in</div>;
  }

  return (
    <>
      <div className="user-container font">
        <div className="profile-info">
          <div className="name-profile">
            <div className="photo">
              <img
                src={userForm.image || defimg}
                alt="Profile"
                onClick={() => setShowPreview(true)}
                style={{ cursor: "pointer" }}
              />
            </div>

            <div className="n">
              <div className="name">{userForm.name}</div>
              <div className="num">{userForm.email}</div>
            </div>
          </div>

          <div className="auths"></div>
        </div>
      </div>

      {showPreview && (
        <div
          className="image-preview-overlay"
          onClick={() => setShowPreview(false)}
        >
          <img
            src={userForm.image || defimg}
            alt="Preview"
            className="image-preview"
            onClick={(e) => e.stopPropagation()}
          />

          <button
            className="preview-close"
            onClick={() => setShowPreview(false)}
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
};

export default Profile;
