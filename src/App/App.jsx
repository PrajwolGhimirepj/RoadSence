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
import { getProfile } from "../../server/Reports/client/api.mjs";
import { setNotification } from "../Redux/slices/NotificationSlice";

const App = () => {
  const dispatch = useDispatch();
  const authMode = useSelector((state) => state.Actions.authMode);

  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      localStorage.removeItem("userinfo");
      dispatch(setUserinfo(null));
      return;
    }

    const controller = new AbortController();
    getProfile(token, controller.signal)
      .then((data) => {
        if (localStorage.getItem("token") !== token) return;
        if (data && data.Email) {
          dispatch(setUserinfo(data));
          localStorage.setItem("userinfo", JSON.stringify(data));
        }
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        if (localStorage.getItem("token") !== token) return;
        if (![401, 404].includes(error.status)) {
          dispatch(
            setNotification({
              message:
                "Unable to restore your session. Please refresh to retry.",
              type: "error",
            }),
          );
          return;
        }
        localStorage.removeItem("token");
        localStorage.removeItem("userinfo");
        dispatch(setUserinfo(null));
      });
    return () => controller.abort();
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
