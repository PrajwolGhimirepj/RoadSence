import "./App.css";
import "./globleutils.css";

import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";

import Map from "../Components/Map/Map";
import Signup from "../Authentication/Signup/Signup";
import Login from "../Authentication/Login/Login";
import Actions from "../Actions/Actions";
import Profile from "../Authentication/Profile/Profile";
import Notifications from "../Notifications/Notifications";
import { setUserinfo } from "../Redux/slices/auth/authSlice";
import { callLogin } from "../Redux/slices/ActionsSlice";

const App = () => {
  const dispatch = useDispatch();
  const authMode = useSelector((state) => state.Actions.authMode);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const savedUser = localStorage.getItem("userinfo");

    if (!token) {
      localStorage.removeItem("userinfo");
      dispatch(setUserinfo(null));
      return;
    }

    if (savedUser) {
      try {
        dispatch(setUserinfo(JSON.parse(savedUser)));
        return;
      } catch {
        localStorage.removeItem("userinfo");
      }
    }

    fetch("/api/profile", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error("Failed to restore session");
        }
        return res.json();
      })
      .then((data) => {
        if (localStorage.getItem("token") !== token) return;
        if (data && data.email) {
          dispatch(setUserinfo(data));
          localStorage.setItem("userinfo", JSON.stringify(data));
        }
      })
      .catch(() => {
        if (localStorage.getItem("token") !== token) return;
        localStorage.removeItem("token");
        localStorage.removeItem("userinfo");
        dispatch(setUserinfo(null));
      });
  }, [dispatch]);

  return (
    <>
      <div className="app-wrapper font">
        <Notifications />
        <div className="layer-upper1">
          <Actions />
        </div>
        <div className="layer-upper2">
          <Profile onLogin={() => dispatch(callLogin())} />
        </div>
        {authMode ? (
          <div className="middle-layer">
            {authMode === "login" ? <Login /> : <Signup />}
          </div>
        ) : null}

        {/* Main MapComponent */}
        <div className="app-container">
          <Map />
        </div>
      </div>
    </>
  );
};
export default App;
