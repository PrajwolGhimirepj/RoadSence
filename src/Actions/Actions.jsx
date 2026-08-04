import "./Actions.css";

import Recenter from "./images/cursor.png";
import user from "./images/user.png";

import { useDispatch } from "react-redux";
import { callRecenter } from "../Redux/slices/ActionsSlice";
import { callSignup } from "../Redux/slices/ActionsSlice";
import { setNotification } from "../Redux/slices/NotificationSlice";

const Controls = () => {
  const Dispatch = useDispatch();

  const handelRecenter = () => {
    Dispatch(callRecenter());
    Dispatch(setNotification("Recenteringg...."));
  };

  return (
    <>
      <div className="actionsContainer font ">
        <div className="rightAction">
          {/* <img className="reCenter" title="View Profile" src={user} alt="" /> */}
          <button className="close" onClick={() => Dispatch(callSignup())}>
            Signup
          </button>
          <button
            className="close"
            onClick={() =>
              Dispatch(
                setNotification("This is a simple Push Notification Test."),
              )
            }
          >
            test
          </button>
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
