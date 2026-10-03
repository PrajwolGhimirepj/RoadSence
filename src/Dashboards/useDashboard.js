import { useEffect, useState } from "react";
import { useSelector } from "react-redux";

export default function useDashboard(load) {
  const reportsVersion = useSelector((state) => state.reports.version);
  const [state, setState] = useState({ items: null, error: "" });
  const [version, setVersion] = useState(0);
  const token = localStorage.getItem("token");
  useEffect(() => {
    const controller = new AbortController();
    let timer;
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
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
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
