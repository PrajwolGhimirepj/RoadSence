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

export default function MyReports() {
  const dispatch = useDispatch();
  const reportsVersion = useSelector((state) => state.Actions.reportsVersion);
  const [items, setItems] = useState([]);

  const load = useCallback(() => {
    const token = localStorage.getItem("token");
    fetch("/api/reports/mine", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((rows) => setItems(Array.isArray(rows) ? rows : []))
      .catch(() =>
        dispatch(
          setNotification({ message: "Failed to load your reports", type: "error" }),
        ),
      );
  }, [dispatch]);

  useEffect(() => {
    load();
  }, [load, reportsVersion]);

  return (
    <div>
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