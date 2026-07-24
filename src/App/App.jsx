import React from "react";
import { useSelector } from "react-redux";
import Map from "../Components/Map/Map";
import "./App.css";
import "./globleutils.css";
import Auth from "../Auth/Auth";
import Controls from "../Layers/ControlsProfile/Controls";

const App = () => {
  const authPopup = useSelector((state) => state.auth.authPopup);

  return (
    <>
      <div className="app-wrapper font">
        <div className="layer-upper1">
          <Controls />
        </div>

        {authPopup ? (
          <div className="layer-upper2">
            <Auth authType={authPopup} />
          </div>
        ) : null}

        <div className="app-container">
          <Map />
        </div>
      </div>
    </>
  );
};
export default App;
