// Displays registered accounts and lets administrators confirm eligible account deletions.
import "../Shared/Dashboards.css";
import { useState } from "react";
import { useDispatch } from "react-redux";
import { getUsers, deleteUser } from "../../../server/Reports/client/api.mjs";
import { reportsByUserDeleted, reportsRefresh } from "../../Redux/slices/ReportsSlice";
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
      await deleteUser(account.Role, account.User_ID, token);
      if (localStorage.getItem("token") !== token) return;
      dispatch(account.Role === "citizen" ? reportsByUserDeleted(account.User_ID) : reportsRefresh());
      dispatch(
        setNotification({
          message: account.Role === "personnel" ? "Personnel account deleted; review history retained" : "Account disabled; report history retained",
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
        <article className="staff-card ap-card" key={`${account.Role}:${account.User_ID}`}>
          <div className="ap-info">
            <strong>{account.UserName}</strong>
            <p>{account.Email}</p>
            <p>
              {account.Role} · {account.Report_Count} report(s)
            </p>
          </div>
          {account.Role !== "admin" &&
            (account.Role !== user.Role || account.User_ID !== user.User_ID) &&
            (confirming === `${account.Role}:${account.User_ID}` ? (
              <div>
                <p>
                  Disable this account and remove its {account.Report_Count}
                   active reports from view? Its history will be retained.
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
                onClick={() => setConfirming(`${account.Role}:${account.User_ID}`)}
              >
                Delete account
              </button>
            ))}
        </article>
      ))}
    </section>
  );
}
