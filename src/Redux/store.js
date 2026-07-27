import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./features/auth/authSlice";
import ActionsReducer from "./features/ActionsSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    Actions: ActionsReducer,
  },
});

export default store;
