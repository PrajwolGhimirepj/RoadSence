import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  authPopup: "",
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setAuthPopup: (state, action) => {
      state.authPopup = action.payload;
    },
    clearAuthPopup: (state) => {
      state.authPopup = "";
    },
  },
});

export const { setAuthPopup, clearAuthPopup } = authSlice.actions;
export default authSlice.reducer;
