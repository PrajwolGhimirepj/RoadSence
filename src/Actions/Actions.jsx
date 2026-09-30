import "./Actions.css";
import { useDispatch, useSelector } from "react-redux";

import Recenter from "./images/cursor.png";
import {
  callRecenter,
  callSignup,
  closeAuth,
  toggleTerrain,
} from "../Redux/slices/ActionsSlice";
import { setNotification } from "../Redux/slices/NotificationSlice";
import { setUserinfo } from "../Redux/slices/auth/authSlice";

const Controls = () => {
  const userinfo = useSelector((state) => state.auth.userinfo);
  const terrainMode = useSelector((state) => state.Actions.terrainMode);
  const isSatellite = terrainMode === "satellite";
  const Dispatch = useDispatch();
  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userinfo");
    Dispatch(setUserinfo(null));
    Dispatch(closeAuth());
    Dispatch(
      setNotification({ message: "Logged out successfully", type: "success" }),
    );
  };

  const handelRecenter = () => {
    Dispatch(callRecenter());
    Dispatch(
      setNotification({
        message: "Finding your current location…",
        type: "info",
      }),
    );
  };

  return (
    <>
      <div className="actionsContainer font ">
        <div className="rightAction">
          {userinfo ? (
            <button type="button" className="close" onClick={handleLogout}>
              Logout
            </button>
          ) : (
            <button className="close" onClick={() => Dispatch(callSignup())}>
              {" "}
              Signup
            </button>
          )}

          <div className="bottom">
            {/* <button
              type="button"
              className="terrainToggle reCenter"
              onClick={() => Dispatch(toggleTerrain())}
              aria-label="Real terrain satellite view"
              aria-pressed={isSatellite}
              title={isSatellite ? "Switch to street view" : "Switch to real terrain (satellite) view"}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 500 500"
                fill="none"
                aria-hidden="true"
              >
                <g
                  stroke="currentColor"
                  strokeWidth="25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M193 190h-23a19 19 0 0 0-19 19v143a19 19 0 0 0 19 19h100a19 19 0 0 0 19-19v-16" />

                  <path d="M230 131h69a20 20 0 0 1 14 6l31 31a20 20 0 0 1 6 14v111a17 17 0 0 1-17 17H236a17 17 0 0 1-17-17V148a17 17 0 0 1 11-16Z" />
                </g>
              </svg>
            </button> */}
            <img
              onClick={() => handelRecenter()}
              title="Recenter"
              className="reCenter"
              src={Recenter}
              alt=""
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default Controls;
