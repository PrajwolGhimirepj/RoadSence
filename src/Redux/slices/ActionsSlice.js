import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  recenter: false,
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

export const { callRecenter, callSignup, callLogin, closeAuth, toggleTerrain, openProfile, closeProfile } =
  actionSlice.actions;
export default actionSlice.reducer;
