import { createSlice } from "@reduxjs/toolkit";
const reportsSlice = createSlice({
  name: "reports",
  initialState: { items: [], loaded: false, error: "", version: 0 },
  reducers: {
    reportsRefresh(state) { state.version += 1; },
    reportsLoading(state) { state.items = []; state.loaded = false; state.error = ""; },
    reportsLoaded(state, action) { state.items = action.payload; state.loaded = true; state.error = ""; },
    reportsFailed(state, action) { state.error = action.payload; },
    reportSaved(state, action) {
      state.version += 1;
      if (action.payload.Status === "Rejected" || action.payload.Master_Report_ID) {
        state.items = state.items.filter((item) => item.Report_ID !== action.payload.Report_ID);
        return;
      }
      const index = state.items.findIndex((item) => item.Report_ID === action.payload.Report_ID);
      if (index < 0) state.items.unshift(action.payload);
      else state.items[index] = action.payload;
    },
    reportsByUserDeleted(state, action) { state.version += 1; state.items = state.items.filter((item) => item.User_ID !== action.payload); },
  },
});
export const { reportsRefresh, reportsLoading, reportsLoaded, reportsFailed, reportSaved, reportsByUserDeleted } = reportsSlice.actions;
export default reportsSlice.reducer;
