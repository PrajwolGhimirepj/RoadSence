import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  recenter: false,
  authMode: null,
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
  },
});

export const { callRecenter, callSignup, callLogin, closeAuth } =
  actionSlice.actions;
export default actionSlice.reducer;
