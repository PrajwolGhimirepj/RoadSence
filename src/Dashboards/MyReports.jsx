import { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setNotification } from "../Redux/slices/NotificationSlice";
import "./PendingQueue.css";
import "./MyReports.css";

const SEVERITY_CLASS = {
  Low: "sev-low",
  Moderate: "sev-moderate",
  High: "sev-high",
};

const STATUS_TEXT = {
  Pending: "Waiting for review",
  Verified: "Verified by road personnel",
  Rejected: "Rejected",
};

// "1h 40m", "25m", "less than a minute"
function formatBlock(totalSeconds) {
  const mins = Math.ceil(totalSeconds / 60);
  if (mins < 1) return "less than a minute";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return [h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ");
}

export default function MyReports() {
  const dispatch = useDispatch();
  const reportsVersion = useSelector((state) => state.Actions.reportsVersion);
  const [items, setItems] = useState([]);
  const [blockSecs, setBlockSecs] = useState(0); // seconds of reporting block left

  const load = useCallback(() => {
    const token = localStorage.getItem("token");
    fetch("/api/reports/mine", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((rows) =>
        // Rejected reports are removed from the reporter's list
        setItems(
          Array.isArray(rows) ? rows.filter((r) => r.status !== "Rejected") : [],
        ),
      )
      .catch(() =>
        dispatch(
          setNotification({ message: "Failed to load your reports", type: "error" }),
        ),
      );
  }, [dispatch]);

  useEffect(() => {
    load();
  }, [load, reportsVersion]);

  // Is the user temporarily blocked from reporting?
  const loadBlock = useCallback(() => {
    const token = localStorage.getItem("token");
    fetch("/api/reports/block-status", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => setBlockSecs(d && d.blocked ? Number(d.seconds_left) || 0 : 0))
      .catch(() => {
        // the banner is optional, ignore failures
      });
  }, []);

  // Re-check on load and every time a report is submitted
  useEffect(() => {
    loadBlock();
  }, [loadBlock, reportsVersion]);

  // Count down once a second while blocked; the banner disappears at 0
  const isBlocked = blockSecs > 0;
  useEffect(() => {
    if (!isBlocked) return undefined;
    const timer = setInterval(() => {
      setBlockSecs((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isBlocked]);

  return (
    <div>
      {isBlocked && (
        <div
          role="alert"
          style={{
            background: "#fff4e5",
            border: "1px solid #f5a623",
            color: "#7a4a00",
            borderRadius: "8px",
            padding: "10px 12px",
            margin: "0 0 12px",
            fontSize: "14px",
            lineHeight: 1.4,
          }}
        >
          <strong>Reporting is paused.</strong> You submitted too many reports
          in a short time. You can report again in{" "}
          <strong>{formatBlock(blockSecs)}</strong>.
        </div>
      )}

      <div className="pq-header">
        <span>{items.length} submitted</span>
        <button className="pq-refresh" onClick={load}>
          Refresh
        </button>
      </div>

      <div className="pq-list">
        {items.length === 0 && (
          <p className="pq-empty">You have not reported anything yet.</p>
        )}

        {items.map((r) => (
          <div key={r.id} className="pq-card">
            <div className="pq-top">
              <span className="pq-title">
                #{r.id} {r.conditions}
              </span>
              <span className={`pq-badge ${SEVERITY_CLASS[r.severity] || ""}`}>
                {r.severity}
              </span>
            </div>

            {r.description && <p className="pq-desc">{r.description}</p>}

            <p className="pq-meta">{new Date(r.created_at).toLocaleString()}</p>

            <span className={`mr-status mr-${r.status.toLowerCase()}`}>
              {STATUS_TEXT[r.status] || r.status}
            </span>

            {r.master_report_id && (
              <p className="mr-note">
                Already reported nearby as #{r.master_report_id}, handled together
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}