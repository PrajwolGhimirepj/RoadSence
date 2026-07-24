import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./features/auth/authSlice";
import controlerReducer from "./features/ControlsSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    controler: controlerReducer,
  },
});

export default store;
