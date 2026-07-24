import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  authPopup: "",
  renderAuth: false,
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
  },
});

export const { setAuthPopup, clearAuthPopup, setRenderAuth } =
  authSlice.actions;
export default authSlice.reducer;
