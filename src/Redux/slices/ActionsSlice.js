import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  recenter: false,
  reportLocationMode: "idle",
  terrainMode: "street",
  authMode: null,
  isProfileOpen: false,
};

const actionSlice = createSlice({
  name: "Actions",
  initialState,
  reducers: {
    openProfile: (state) => {
      if (!state.authMode) state.isProfileOpen = true;
    },
    closeProfile: (state) => {
      state.isProfileOpen = false;
    },
    toggleTerrain: (state) => {
      state.terrainMode = state.terrainMode === "street" ? "satellite" : "street";
    },
    callRecenter: (state) => {
      state.recenter = !state.recenter;
    },
    setReportLocationMode: (state, action) => {
      state.reportLocationMode = action.payload;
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
  },
});

export const { callRecenter, setReportLocationMode, callSignup, callLogin, closeAuth, toggleTerrain, openProfile, closeProfile } =
  actionSlice.actions;
export default actionSlice.reducer;
