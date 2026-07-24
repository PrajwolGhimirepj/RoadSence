import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  recenter: false,
};

const controlsSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    callRecenter: (state) => {
      state.recenter = !state.recenter;
      console.log(state.recenter);
    },
  },
});

export const { callRecenter } = controlsSlice.actions;
export default controlsSlice.reducer;
