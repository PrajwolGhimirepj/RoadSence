import "./Actions.css";

import Recenter from "./images/cursor.png";
import user from "./images/user.png";

import { useDispatch } from "react-redux";
import { callRecenter } from "../Redux/features/ActionsSlice";
import { callSignup } from "../Redux/features/ActionsSlice";

const Controls = () => {
  const Dispatch = useDispatch();

  return (
    <>
      <div className="actionsContainer font ">
        <div className="rightAction">
          {/* <img className="reCenter" title="View Profile" src={user} alt="" /> */}
          <button className="close" onClick={() => Dispatch(callSignup())}>
            Login
          </button>
          <img
            onClick={() => Dispatch(callRecenter())}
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
