import { useEffect, useState } from "react";
import { useSelector } from "react-redux";

export default function useDashboard(load) {
  const reportsVersion = useSelector((state) => state.reports.version);
  const [state, setState] = useState({ items: null, error: "" });
  const [version, setVersion] = useState(0);
  const token = localStorage.getItem("token");
  useEffect(() => {
    const controller = new AbortController();
    load(token, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setState({ items, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({ items: null, error: error.message });
      });
    return () => controller.abort();
  }, [load, token, version, reportsVersion]);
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
