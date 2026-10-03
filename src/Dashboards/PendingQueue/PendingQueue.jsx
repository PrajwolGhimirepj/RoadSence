// Displays pending or verified groups for staff review and resolution.
import "../Shared/Dashboards.css";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  getPendingReports,
  getVerifiedReports,
  reviewReport,
} from "../../../server/Reports/client/api.mjs";
import { reportSaved } from "../../Redux/slices/ReportsSlice";
import { setNotification } from "../../Redux/slices/NotificationSlice";
import "../Shared/ReportCards.css";
import "./PendingQueue.css";
import useDashboard from "../hooks/useDashboard";
import { formatReportTime } from "../../../shared/report-time.mjs";
import ReportStatus from "../ReportStatus/ReportStatus";
import ReportHistory from "../ReportStatus/ReportHistory";

// Load report groups and track review or resolution requests and errors.
export default function PendingQueue({ verified = false }) {
  const { items, error, loading, refresh, token } =
    useDashboard(verified ? getVerifiedReports : getPendingReports);
  const heading = verified ? "Verified reports" : "Report review queue";
  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState("");
  const dispatch = useDispatch();
  const canReview = useSelector((state) => state.auth.userinfo?.Role === "personnel");
  // Submit a revision-checked group decision and refresh stale or updated results.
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
      dispatch(reportSaved(saved));
      dispatch(setNotification({ message: `Report group #${saved.Report_ID} ${Status.toLowerCase()}`, type: "success" }));
      refresh();
    } catch (err) {
      setActionError(err.message);
      if (err.status === 409) refresh();
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="staff-dashboard" aria-label={heading}>
      <div className="staff-heading">
        <h3>{heading}{items ? ` (${items.length})` : ""}</h3>
        <button
          type="button"
          onClick={refresh}
          disabled={loading || busy !== null}
        >
          Refresh
        </button>
      </div>
      <p>
        {verified ? "Personnel can mark a report resolved when the road issue is fixed. Linked reports are resolved together and leave this dashboard immediately. They remain on the map and in each reporter's Resolved section for 24 hours, then are deleted." : "Reports sharing a condition within 100 metres are handled together. Personnel review all linked evidence before deciding on the group."}
      </p>
      {loading && <p role="status">Loading reports…</p>}
      {(error || actionError) && (
        <p className="staff-error" role="alert">
          {error || actionError}
        </p>
      )}
      {items?.length === 0 && <p>{verified ? "No verified reports awaiting resolution." : "No reports waiting for review."}</p>}
      {items?.map((report) => (
        <article className="staff-card pq-card" key={report.Report_ID}>
          <strong>
            #{report.Report_ID} · {report.Condition_Type}
          </strong>
          <p>
            {report.Severity} severity · By {report.Reporter_Name}
          </p>
          <p>{report.Description}</p>
          {verified && <ReportStatus report={report} />}
          {report.Image_Link && (
            <a href={report.Image_Link} target="_blank" rel="noreferrer">
              <img src={report.Image_Link} alt="Report evidence" />
            </a>
          )}
          <p>
            {Number(report.Latitude).toFixed(6)},{" "}
            {Number(report.Longitude).toFixed(6)}
          </p>
          {!verified && report.Created_At && (
            <small>{formatReportTime(report.Created_At)}</small>
          )}
          {report.Duplicate_Count > 0 && (
            <details className="pq-dup">
              <summary>{report.Duplicate_Count} linked report(s) - review evidence</summary>
              {report.Duplicates.map((duplicate) => (
                <article className="staff-card" key={duplicate.Report_ID}>
                  <strong>#{duplicate.Report_ID} - {duplicate.Condition_Type}</strong>
                  <p>{duplicate.Reporter_Name} - {duplicate.Severity}</p>
                  <p>{duplicate.Description}</p>
                  <small>{formatReportTime(duplicate.Created_At)}</small>
                  <p>{Number(duplicate.Latitude).toFixed(6)}, {Number(duplicate.Longitude).toFixed(6)}</p>
                  {duplicate.Image_Link && <a href={duplicate.Image_Link} target="_blank" rel="noreferrer"><img src={duplicate.Image_Link} alt="Linked report evidence" /></a>}
                </article>
              ))}
            </details>
          )}
          {canReview && <div className="staff-buttons">
            <button
              type="button"
              disabled={busy !== null}
              className="pq-btn pq-verify"
              onClick={() => decide(report, verified ? "Resolved" : "Verified")}
            >
              {verified ? "Mark resolved" : "Verify group"}
            </button>
            {!verified && <button
              type="button"
              disabled={busy !== null}
              className="pq-btn pq-reject"
              onClick={() => decide(report, "Rejected")}
            >
              Reject group
            </button>}
            {busy === report.Report_ID && <span role="status">Saving…</span>}
          </div>}
          <ReportHistory report={report} />
        </article>
      ))}
    </section>
  );
}
