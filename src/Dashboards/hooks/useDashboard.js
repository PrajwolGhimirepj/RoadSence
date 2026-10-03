// Shared hook for authenticated dashboard loading, errors, and periodic/manual refresh.
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";

// Load dashboard rows and reload when the session, reports, or refresh counter changes.
export default function useDashboard(load) {
  const reportsVersion = useSelector((state) => state.reports.version);
  const [state, setState] = useState({ items: null, error: "" });
  const [version, setVersion] = useState(0);
  const token = localStorage.getItem("token");
  // Keep one cancellable request cycle and schedule the next load after it settles.
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    // Fetch current rows, surface failures, and schedule another refresh in one minute.
    const reload = () => load(token, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setState({ items, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({ items: null, error: error.message });
      })
      .finally(() => {
        if (!controller.signal.aborted) timer = setTimeout(reload, 60_000);
      });
    void reload();
    // Stop requests and scheduled refreshes when the dashboard or dependencies change.
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [load, token, version, reportsVersion]);
  // Clear displayed results and trigger an immediate reload from the API.
  function refresh() {
    setState({ items: null, error: "" });
    setVersion((value) => value + 1);
  }
  return {
    ...state,
    refresh,
    token,
    loading: state.items === null && !state.error,
  };
}
