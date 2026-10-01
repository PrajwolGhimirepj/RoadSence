import { useCallback, useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { setNotification } from "../Redux/slices/NotificationSlice";
import { refreshReports } from "../Redux/slices/ActionsSlice";
import "./PendingQueue.css";

const SEVERITY_CLASS = {
  Low: "sev-low",
  Moderate: "sev-moderate",
  High: "sev-high",
};

export default function PendingQueue() {
  const dispatch = useDispatch();
  const [items, setItems] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    const token = localStorage.getItem("token");
    fetch("/api/reports/pending", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((rows) => setItems(Array.isArray(rows) ? rows : []))
      .catch(() =>
        dispatch(
          setNotification({ message: "Failed to load queue", type: "error" }),
        ),
      );
  }, [dispatch]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (id, status) => {
    const token = localStorage.getItem("token");
    setBusyId(id);
    try {
      const res = await fetch(`/api/reports/${id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed");
      dispatch(
        setNotification({
          message: `Report #${id} ${status.toLowerCase()}`,
          type: "success",
        }),
      );
      dispatch(refreshReports());
      load();
    } catch (e) {
      dispatch(setNotification({ message: e.message, type: "error" }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="pq-header">
        <span>{items.length} waiting for review</span>
        <button className="pq-refresh" onClick={load}>
          Refresh
        </button>
      </div>

      <div className="pq-list">
        {items.length === 0 && (
          <p className="pq-empty">No reports waiting. Nice work.</p>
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

            <p className="pq-meta">
              By {r.reporter_email}
              <br />
              {new Date(r.created_at).toLocaleString()}
            </p>

            {r.duplicate_count > 0 && (
              <p className="pq-dup">
                {r.duplicate_count} duplicate report
                {r.duplicate_count > 1 ? "s" : ""} within 100 m
              </p>
            )}

            <div className="pq-actions">
              <button
                className="pq-btn pq-verify"
                disabled={busyId === r.id}
                onClick={() => decide(r.id, "Verified")}
              >
                Verify
              </button>
              <button
                className="pq-btn pq-reject"
                disabled={busyId === r.id}
                onClick={() => decide(r.id, "Rejected")}
              >
                Reject
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}