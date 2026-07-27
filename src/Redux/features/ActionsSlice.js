import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  recenter: false,
  signup: false,
};

const actionSlice = createSlice({
  name: "Actions",
  initialState,
  reducers: {
    callRecenter: (state) => {
      state.recenter = !state.recenter;
    },
    callSignup: (state) => {
      state.signup = !state.signup;
    },
  },
});

export const { callRecenter, callSignup } = actionSlice.actions;
export default actionSlice.reducer;
