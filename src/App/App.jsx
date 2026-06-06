import React from "react";
import Map from "../Components/Map/Map";
import "./App.css";
import SideBar from "../Components/SideBar/SideBar";
import Popcard from "../Components/popcard/PopCard";

const App = () => {
  return (
    <>
      <div className="app-wrapper  font">
        <div className="app-container ">
          {/* <SideBar /> */}
          <Map />
          <Popcard/>
        </div>
      </div>
    </>
  );
};
export default App;
