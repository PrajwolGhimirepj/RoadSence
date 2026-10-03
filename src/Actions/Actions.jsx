import "./Actions.css";
import { useDispatch, useSelector } from "react-redux";

import Recenter from "./images/cursor.png";
import {
  callRecenter,
  callLogin,
  setReportLocationMode,
  callSignup,
  closeAuth,
} from "../Redux/slices/ActionsSlice";
import { setNotification } from "../Redux/slices/NotificationSlice";
import { setUserinfo } from "../Redux/slices/auth/authSlice";

const Controls = () => {
  const userinfo = useSelector((state) => state.auth.userinfo);
  const reportLocationMode = useSelector((state) => state.Actions.reportLocationMode);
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

  const addReport = () => {
    if (userinfo && userinfo.Role !== "citizen") return;
    Dispatch(setReportLocationMode("locating"));
    if (!userinfo) {
      Dispatch(callLogin());
      Dispatch(setNotification({ message: "Log in to report a road issue.", type: "info" }));
    }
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
            {(!userinfo || userinfo.Role === "citizen") && <button
              type="button"
              className="reCenter add-report-action"
              onClick={addReport}
              disabled={reportLocationMode === "locating"}
              aria-label="Add report"
              aria-busy={reportLocationMode === "locating"}
              title={reportLocationMode === "locating" && userinfo ? "Finding your location…" : "Add report"}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </button>}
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
