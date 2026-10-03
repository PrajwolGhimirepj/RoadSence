// Shows the citizen's submitted reports, review status, and reporting-pause notice.
import "../Shared/Dashboards.css";
import { getMyReports } from "../../../server/Reports/client/api.mjs";
import useDashboard from "../hooks/useDashboard";
import ReportStatus from "../ReportStatus/ReportStatus";
import ReportHistory from "../ReportStatus/ReportHistory";
import ReportBlockNotice from "../ReportBlockNotice/ReportBlockNotice";
import "../Shared/ReportCards.css";
import "./MyReports.css";

// Render the signed-in citizen's report history with refresh and loading states.
export default function MyReports({ resolved = false }) {
  const { items, error, loading, refresh } = useDashboard(getMyReports);
  const visible = items?.filter((report) => (report.Status === "Resolved") === resolved);
  return (
    <section className="staff-dashboard" aria-label={resolved ? "Resolved reports" : "My reports"}>
      {!resolved && <ReportBlockNotice />}
      <div className="pq-header">
        <span>{visible ? `${visible.length} ${resolved ? "resolved" : "submitted"}` : resolved ? "Resolved reports" : "My reports"}</span>
        <button className="pq-refresh" onClick={refresh} disabled={loading}>
          Refresh
        </button>
      </div>
      {loading && <p role="status">Loading reports…</p>}
      {error && (
        <p className="staff-error" role="alert">
          {error}
        </p>
      )}
      {resolved && <p>Resolved reports remain here and on the map for 24 hours after resolution, then are deleted.</p>}
      {visible?.length === 0 && (
        <p className="pq-empty">
          {resolved ? "No resolved reports yet." : "No active reports. Double-click the map to add one."}
        </p>
      )}
      <div className="pq-list">
        {visible?.map((report) => (
          <article className="pq-card staff-card" key={report.Report_ID}>
            <div className="pq-top">
              <strong>
                #{report.Report_ID} · {report.Condition_Type}
              </strong>
              <span className={`pq-badge sev-${report.Severity.toLowerCase()}`}>
                {report.Severity}
              </span>
            </div>
            <p>{report.Description}</p>
            {report.Image_Link && (
              <img src={report.Image_Link} alt="Reported road condition" />
            )}
            <ReportStatus report={report} />
            <ReportHistory report={report} />
            {report.Master_Report_ID && (
              <p className="mr-note">
                Linked to nearby report #{report.Master_Report_ID}; reviewed
                together.
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
