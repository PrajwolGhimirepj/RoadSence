import { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setNotification } from "../Redux/slices/NotificationSlice";
import "./AdminPanel.css";

export default function AdminPanel() {
  const dispatch = useDispatch();
  const me = useSelector((state) => state.auth.userinfo);
  const [users, setUsers] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    const token = localStorage.getItem("token");
    fetch("/api/admin/users", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((rows) => setUsers(Array.isArray(rows) ? rows : []))
      .catch(() =>
        dispatch(
          setNotification({ message: "Failed to load accounts", type: "error" }),
        ),
      );
  }, [dispatch]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (u) => {
    const ok = window.confirm(
      `Delete ${u.email}? This also deletes their ${u.report_count} report(s). This cannot be undone.`,
    );
    if (!ok) return;

    const token = localStorage.getItem("token");
    setBusyId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed");
      dispatch(setNotification({ message: `Deleted ${u.email}`, type: "success" }));
      load();
    } catch (e) {
      dispatch(setNotification({ message: e.message, type: "error" }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="ap-header">
        <span>{users.length} accounts</span>
        <button className="ap-refresh" onClick={load}>
          Refresh
        </button>
      </div>

      <div className="ap-list">
        {users.map((u) => (
          <div key={u.id} className="ap-card">
            <div className="ap-info">
              <span className="ap-email">{u.email}</span>
              <span className="ap-meta">
                <span className={`ap-role ap-role-${u.role}`}>{u.role}</span>
                {u.report_count} report{u.report_count === 1 ? "" : "s"}
              </span>
            </div>

            {u.role !== "admin" && u.id !== me?.id && (
              <button
                className="ap-delete"
                disabled={busyId === u.id}
                onClick={() => remove(u)}
              >
                Delete
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}