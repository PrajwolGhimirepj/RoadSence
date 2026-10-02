import { getMyReports } from "../../server/Reports/client/api.mjs";
import useDashboard from "./useDashboard";
import ReportStatus from "./ReportStatus";
import ReportBlockNotice from "./ReportBlockNotice";
import "./PendingQueue.css";
import "./MyReports.css";

export default function MyReports() {
  const { items, error, loading, refresh } = useDashboard(getMyReports);
  return (
    <section className="staff-dashboard" aria-label="My reports">
      <ReportBlockNotice />
      <div className="pq-header">
        <span>{items ? `${items.length} submitted` : "My reports"}</span>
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
      {items?.length === 0 && (
        <p className="pq-empty">
          No reports yet. Double-click the map to add one.
        </p>
      )}
      <div className="pq-list">
        {items?.map((report) => (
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
