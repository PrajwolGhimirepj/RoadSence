import React from "react";
import Map from "../Components/Map/Map";
import "./App.css";
import SideBar from "../Components/SideBar/SideBar";

const App = () => {
  return (
    <>
      <div className="app-wrapper  font">
        <div className="app-container ">
          <SideBar clsss />
          <Map />
        </div>
      </div>
    </>
  );
};
export default App;
