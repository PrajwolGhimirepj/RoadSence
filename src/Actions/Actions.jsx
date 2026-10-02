import "./Actions.css";
import { useDispatch, useSelector } from "react-redux";

import Recenter from "./images/cursor.png";
import {
  callRecenter,
  callSignup,
  closeAuth,
} from "../Redux/slices/ActionsSlice";
import { setNotification } from "../Redux/slices/NotificationSlice";
import { setUserinfo } from "../Redux/slices/auth/authSlice";

const Controls = () => {
  const userinfo = useSelector((state) => state.auth.userinfo);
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
