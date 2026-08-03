import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  authPopup: "",
  renderAuth: false,
  userinfo: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setAuthPopup: (state, action) => {
      state.authPopup = action.payload;
      console.log(state.authPopup);
    },
    clearAuthPopup: (state) => {
      state.authPopup = "";
    },
    setRenderAuth: (state) => {
      state.renderAuth = !state.renderAuth;
      console.log(state.renderAuth);
    },
    setUserinfo: (state, action) => {
      state.userinfo = action.payload;
      console.log(state.userinfo);
    },
  },
});

export const { setAuthPopup, clearAuthPopup, setRenderAuth, setUserinfo } =
  authSlice.actions;
export default authSlice.reducer;
