// Shows a countdown while the signed-in citizen is temporarily blocked from reporting.
import "./ReportBlockNotice.css";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { getReportBlockStatus } from "../../../server/Reports/client/api.mjs";

// Fetch the reporting pause and update its remaining time until it expires.
export default function ReportBlockNotice() {
  const reportsVersion = useSelector((state) => state.reports.version);
  const token = localStorage.getItem("token");
  const [seconds, setSeconds] = useState(0);
  // Reload the pause when reports change and stop the timer when this notice unmounts.
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    if (!token) return;
    getReportBlockStatus(token, controller.signal)
      .then((status) => {
        if (controller.signal.aborted) return;
        const remaining = status.blocked
          ? Math.max(0, Number(status.seconds_left) || 0)
          : 0;
        const deadline = Date.now() + remaining * 1000;
        setSeconds(remaining);
        if (remaining)
          // Use the deadline to keep the countdown accurate after background-tab delays.
          timer = setInterval(() => {
            const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
            setSeconds(left);
            if (!left) clearInterval(timer);
          }, 1000);
      })
      .catch(() => {
        /* The server enforces limits even if this optional notice fails. */
      });
    // Cancel the pending request and countdown when dependencies change or unmount.
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [reportsVersion, token]);
  if (!seconds) return null;
  const minutes = Math.ceil(seconds / 60);
  const wait = [
    minutes >= 60 ? `${Math.floor(minutes / 60)}h` : "",
    minutes % 60 ? `${minutes % 60}m` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <p className="report-block-notice" role="status">
      <strong>Reporting is paused.</strong> You submitted too many reports. You
      can report again in <strong>{wait}</strong>.
    </p>
  );
}
