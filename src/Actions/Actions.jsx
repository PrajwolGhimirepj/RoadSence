

import "./Actions.css";

import Recenter from "./images/cursor.png";

import { useDispatch, useSelector } from "react-redux";
import { callRecenter } from "../Redux/slices/ActionsSlice";
import { callSignup } from "../Redux/slices/ActionsSlice";
import { setNotification } from "../Redux/slices/NotificationSlice";

const Controls = () => {
  const Dispatch = useDispatch();
  const user = useSelector((state) => state.auth.userinfo);

  const handelRecenter = () => {
    Dispatch(callRecenter());
    Dispatch(setNotification("Recenteringg...."));
  };

  return (
    <>
      <div className="actionsContainer font ">
        <div className="rightAction">
          {!user && (
            <button className="close" onClick={() => Dispatch(callSignup())}>
              Signup
            </button>
          )}
          <img
            onClick={() => handelRecenter()}
            title="Recenter"
            className="reCenter"
            src={Recenter}
            alt=""
          />
        </div>
      </div>
    </>
  );
};

export default Controls;