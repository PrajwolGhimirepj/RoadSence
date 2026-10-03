// Displays a report's review status and timestamps in Nepal time.
import "./ReportStatus.css";

import { formatReportTime } from "../../../shared/report-time.mjs";

const labels = {
  Pending: "Waiting for review",
  Verified: "Verified by road personnel",
  Rejected: "Rejected by road personnel",
  Resolved: "Resolved by road personnel",
};
// Render a recognized status with available submission and review timestamps.
export default function ReportStatus({ report }) {
  if (!labels[report.Status]) return null;
  return (
    <div className="report-review-meta">
      <span
        className={`report-review-status report-review-${report.Status.toLowerCase()}`}
      >
        {labels[report.Status]}
      </span>
      {report.Created_At && (
        <small>Submitted {formatReportTime(report.Created_At)}</small>
      )}
      {report.Reviewed_At && (
        <small>Reviewed {formatReportTime(report.Reviewed_At)}</small>
      )}
      {report.Resolved_At && (
        <small>Resolved {formatReportTime(report.Resolved_At)}</small>
      )}
    </div>
  );
}
