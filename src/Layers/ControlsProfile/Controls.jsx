import "./Controls.css"
import Profile from "../../Auth/Profile/Profile"
import Recenter from "./cursor.png"
import user from "./user.png"
import {useState} from "react"

const Controls=()=>{

const [profileClose,setProfileClose]=useState(true);

 const handelClose=()=>{
   setProfileClose(!profileClose);
 }

    return(
        <>
      <div className="controlsProfileCon font ">
       <div className="leftProfileCon"
       >
        <span   style={{display:profileClose?"none":"block"}}> <Profile/></span>
     </div> 
       <div className="rightControlerCon">
        <button className="login font" onClick={()=>handelClose()}>LOGIN</button>
        {/* <img className="reCenter" onClick={()=>handelClose()} src={user} alt="" /> */}
        <img className="reCenter" src={Recenter} alt="" />
    
        </div>      

      </div>
        </>
    );
}

export default Controls;