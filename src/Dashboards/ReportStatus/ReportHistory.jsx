import { useEffect, useState } from "react";
import { getReportHistory } from "../../../server/Reports/client/api.mjs";
import { formatReportTime } from "../../../shared/report-time.mjs";

export default function ReportHistory({ report }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState({ rows: null, error: "" });
  const token = localStorage.getItem("token");
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    getReportHistory(report.Report_ID, token, controller.signal)
      .then((rows) => { if (!controller.signal.aborted) setResult({ rows, error: "" }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ rows: null, error: error.message }); });
    return () => controller.abort();
  }, [open, report.Report_ID, report.Revision, token]);
  return <details className="report-history" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Report history</summary>
    {open && <>
      {result.error && <p role="alert">{result.error}</p>}
      {!result.rows && !result.error && <p role="status">Loading history...</p>}
      {result.rows?.length === 0 && <p>No actions recorded.</p>}
      {result.rows?.map((action) => <div className="report-history-entry" key={action.Action_ID}>
        <strong>{action.Action_Type} — {action.New_Status}</strong>
        <small>{action.Actor_Name} ({action.Actor_Role}) · {formatReportTime(action.Created_At)}</small>
      </div>)}
    </>}
  </details>;
}
