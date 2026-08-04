import "./App.css";
import "./globleutils.css";

import { useSelector } from "react-redux";

import Map from "../Components/Map/Map";
import Signup from "../Authentication/Signup/Signup";
import Actions from "../Actions/Actions";
import Profile from "../Authentication/Profile/Profile";
import Notifications from "../Notifications/Notifications";

const App = () => {
  // Which authComponent to Render and wheather to render State obtained form Actions.jsx

  const showLogin = useSelector((state) => state.Actions.signup);

  return (
    <>
      <div className="app-wrapper font">
        <Notifications />
        <div className="layer-upper1">
          <Actions />
        </div>
        <div className="layer-upper2">
          <Profile />
        </div>
        {showLogin ? (
          <div className="middle-layer">
            <Signup />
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
