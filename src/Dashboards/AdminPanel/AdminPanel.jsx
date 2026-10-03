// Displays registered accounts and lets administrators confirm eligible account deletions.
import "../Shared/Dashboards.css";
import { useState } from "react";
import { useDispatch } from "react-redux";
import { getUsers, deleteUser } from "../../../server/Reports/client/api.mjs";
import { reportsByUserDeleted } from "../../Redux/slices/ReportsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import "./AdminPanel.css";
import useDashboard from "../hooks/useDashboard";

// Load account cards and manage deletion confirmation and request feedback.
export default function AdminPanel({ user }) {
  const { items, error, loading, refresh, token } = useDashboard(getUsers);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const dispatch = useDispatch();
  // Delete the confirmed account, update map data, and refresh the account list.
  async function remove(account) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    try {
      await deleteUser(account.User_ID, token);
      if (localStorage.getItem("token") !== token) return;
      dispatch(reportsByUserDeleted(account.User_ID));
      dispatch(
        setNotification({
          message: "Account and its reports deleted",
          type: "success",
        }),
      );
      setConfirming(null);
      refresh();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="staff-dashboard" aria-label="Account management">
      <div className="staff-heading">
        <h3>Accounts{items ? ` (${items.length})` : ""}</h3>
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => {
            setConfirming(null);
            refresh();
          }}
        >
          Refresh
        </button>
      </div>
      {loading && <p role="status">Loading accounts…</p>}
      {(error || actionError) && (
        <p className="staff-error" role="alert">
          {error || actionError}
        </p>
      )}
      {items?.map((account) => (
        <article className="staff-card ap-card" key={account.User_ID}>
          <div className="ap-info">
            <strong>{account.UserName}</strong>
            <p>{account.Email}</p>
            <p>
              {account.Role} · {account.Report_Count} report(s)
            </p>
          </div>
          {account.Role !== "admin" &&
            account.User_ID !== user.User_ID &&
            (confirming === account.User_ID ? (
              <div>
                <p>
                  Delete this account and all {account.Report_Count} of its
                  reports? This cannot be undone.
                </p>
                <div className="staff-buttons">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(account)}
                  >
                    {busy ? "Deleting…" : "Confirm deletion"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirming(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(account.User_ID)}
              >
                Delete account
              </button>
            ))}
        </article>
      ))}
    </section>
  );
}
