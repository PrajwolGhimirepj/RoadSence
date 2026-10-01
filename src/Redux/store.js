import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/auth/authSlice";
import ActionsReducer from "./slices/ActionsSlice";
import NotificationReducer from "./slices/NotificationSlice";
import reportsReducer from "./slices/ReportsSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    Actions: ActionsReducer,
    Notification: NotificationReducer,
    reports: reportsReducer,
  },
});

export default store;
