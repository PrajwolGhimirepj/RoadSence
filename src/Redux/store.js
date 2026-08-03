import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/auth/authSlice";
import ActionsReducer from "./slices/ActionsSlice";
import NotificationReducer from "./slices/NotificationSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    Actions: ActionsReducer,
    Notification: NotificationReducer,
  },
});

export default store;
