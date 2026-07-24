import "./Controls.css"
import Profile from "../../Auth/Profile/Profile"
import Recenter from "./cursor.png"
import user from "./user.png"
import {useState} from "react"
import {useDispatch} from "react-redux"
import {callRecenter} from "../../Redux/features/ControlsSlice";

const Controls=()=>{

const [profileClose,setProfileClose]=useState(true);

 const handelClose=()=>{
   setProfileClose(!profileClose);
 }
 const Dispatch =useDispatch();

    return(
        <>
      <div className="controlsProfileCon font ">
       <div className="leftProfileCon"
       >
        <span   style={{display:profileClose?"none":"block"}}> <Profile  close={handelClose}  /></span>
     </div> 
       <div className="rightControlerCon">
        {/* <button className="login font" onClick={()=>handelClose()}>LOGIN</button> */}
        <img className="reCenter" title="View Profile" onClick={()=>handelClose()} src={user} alt="" />
        <img   onClick={()=>Dispatch(callRecenter())}  title="Recenter" className="reCenter" src={Recenter} alt="" />
    
        </div>      

      </div>
        </>
    );
}

export default Controls;