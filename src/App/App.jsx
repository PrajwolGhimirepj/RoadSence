import React from "react";
import { useSelector } from "react-redux";
import Map from "../Components/Map/Map";
import "./App.css";
import "./globleutils.css";
import Auth from "../Auth/auth";
import Controls from "../Layers/ControlsProfile/Controls";
import { useEffect } from "react";
import Test from "../Tests/Test"
import Sidebar from "../Components/Sidebar/Sidebar"

const App = () => {
  const authPopup = useSelector((state) => state.auth.authPopup);
  const authRender =useSelector((state)=>state.auth.renderAuth)

useEffect(()=>{
console.log( " from app" , authRender)
},[authPopup])

  return (
    <>
      <div className="app-wrapper font">
        <div className="layer-upper1">
          <Sidebar/>
          <Controls />
        </div>

     {
  authRender ? (
    <div className="middle-layer">
      <Auth authType={authPopup} />
    </div>
  ) : null
}
    
    
        {/* <div className="app-container">
          <Map />
        </div> */}


{/* <Test/> */}
      </div>
    </>
  );
};
export default App;
