import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  recenter: false,
  authMode: null,
  reportsVersion: 0,
};

const actionSlice = createSlice({
  name: "Actions",
  initialState,
  reducers: {
    callRecenter: (state) => {
      state.recenter = !state.recenter;
    },
    callSignup: (state) => {
      state.authMode = state.authMode === "signup" ? null : "signup";
    },
    callLogin: (state) => {
      state.authMode = state.authMode === "login" ? null : "login";
    },
    closeAuth: (state) => {
      state.authMode = null;
    },
    refreshReports: (state) => {
      state.reportsVersion += 1;
    },
  },
});

export const {
  callRecenter,
  callSignup,
  callLogin,
  closeAuth,
  refreshReports,
} = actionSlice.actions;
export default actionSlice.reducer;