import { useState } from "react";
import { useDispatch } from "react-redux";
import {
  getPendingReports,
  reviewReport,
} from "../../server/Reports/client/api.mjs";
import { reportDeleted, reportSaved } from "../Redux/slices/ReportsSlice";
import { setNotification } from "../Redux/slices/NotificationSlice";
import useDashboard from "./useDashboard";
import { formatReportTime } from "../../shared/report-time.mjs";

export default function PendingQueue() {
  const { items, error, loading, refresh, token } =
    useDashboard(getPendingReports);
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState("");
  const dispatch = useDispatch();
  async function decide(report, Status) {
    if (busy !== null) return;
    setBusy(report.Report_ID);
    setActionError("");
    try {
      const saved = await reviewReport(
        report.Report_ID,
        { Status, Revision: report.Revision },
        token,
      );
      if (localStorage.getItem("token") !== token) return;
      if (saved === null) {
        dispatch(reportDeleted(report.Report_ID));
        dispatch(
          setNotification({
            message: `Report #${report.Report_ID} rejected`,
            type: "success",
          }),
        );
      } else {
        dispatch(reportSaved(saved));
        dispatch(
          setNotification({
            message: `Report #${saved.Report_ID} ${Status.toLowerCase()}`,
            type: "success",
          }),
        );
      }
      refresh();
    } catch (err) {
      setActionError(err.message);
      if (err.status === 409) refresh();
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="staff-dashboard" aria-label="Report review queue">
      <div className="staff-heading">
        <h3>Report review queue{items ? ` (${items.length})` : ""}</h3>
        <button
          type="button"
          onClick={refresh}
          disabled={loading || busy !== null}
        >
          Refresh
        </button>
      </div>
      <p>
        Review each report on its own evidence. Nearby matches are suggestions,
        not confirmed duplicates.
      </p>
      {loading && <p role="status">Loading reports…</p>}
      {(error || actionError) && (
        <p className="staff-error" role="alert">
          {error || actionError}
        </p>
      )}
      {items?.length === 0 && <p>No reports waiting for review.</p>}
      {items?.map((report) => (
        <article className="staff-card" key={report.Report_ID}>
          <strong>
            #{report.Report_ID} · {report.Condition_Type}
          </strong>
          <p>
            {report.Severity} severity · By {report.Reporter_Name}
          </p>
          <p>{report.Description}</p>
          {report.Image_Link && (
            <a href={report.Image_Link} target="_blank" rel="noreferrer">
              <img src={report.Image_Link} alt="Report evidence" />
            </a>
          )}
          <p>
            {Number(report.Latitude).toFixed(6)},{" "}
            {Number(report.Longitude).toFixed(6)}
          </p>
          {report.Created_At && (
            <small>{formatReportTime(report.Created_At)}</small>
          )}
          {report.Nearby_Count > 0 && (
            <p className="staff-nearby">
              {report.Nearby_Count} other report(s) of this condition within 100
              m.
            </p>
          )}
          <div className="staff-buttons">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => decide(report, "Verified")}
            >
              Verify
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => decide(report, "Rejected")}
            >
              Reject
            </button>
            {busy === report.Report_ID && <span role="status">Saving…</span>}
          </div>
        </article>
      ))}
    </section>
  );
}
