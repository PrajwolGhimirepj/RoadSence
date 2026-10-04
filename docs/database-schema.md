# Database schema notes

`server/Database/schema.sql` defines the seven tables. Admin and Personnel have
no `Deleted_At` column. Admin accounts cannot be deleted through the app;
personnel accounts are physically deleted. Their report actions remain until
the report is deleted, with a null personnel reference shown as "Deleted account".
Users still use `Deleted_At` for citizen account deletion.

`Report_Actions` records citizen submissions/edits and personnel decisions.
Each action stores one `Status`: the report status resulting from that action.
The history API and display use this same field, without previous/new status pairs.
It has neither `Actor_Admin_ID` nor `Notes`. Admins can view reports but cannot
submit, edit, verify, reject, or resolve them.

| Reports column | Purpose |
| --- | --- |
| `Revision` | A version number incremented when report evidence, status, or group membership changes. Personnel submit the version they reviewed; a mismatch rejects their stale decision and asks them to refresh. It does not store old report copies. |
| `Master_Report_ID` | Links a duplicate report to the original report about the same issue. Null means an original or standalone report. Matching uses a shared condition within 100 metres. A group gets one map marker and is reviewed together. |
| `Reviewed_At` | When personnel verified or rejected the report. For rejected reports, the 24-hour deletion timer starts here. |
| `Resolved_At` | When personnel resolved the report. Starts its 24-hour map visibility and deletion timer. |
| `Rejection_Detected_At` | Fallback only for old/incomplete rejected records missing both review and creation timestamps. Records the first cleanup detection so they can expire after 24 hours without inventing a review date. Normal app rejections use `Reviewed_At`. |
| `Archived_At` | Hides a citizen's reports when an admin deletes that citizen account, while retaining the rows and action history. It is not used for rejected/resolved expiry; those reports are physically deleted. |

Rejected reports disappear from every map immediately and are deleted 24 hours
after rejection. Resolved reports stay on the map and in the owner's dashboard
for 24 hours after resolution, then are deleted. Deletion also removes the
report's conditions and action history; surviving linked reports are detached.

Cleanup runs at startup, every minute, and before report API requests. Thus a
database row is removed on the first cleanup pass at or after its deadline.
Normal setup preserves data and performs no migrations. An older schema needs
a separate database or an explicit development reset; a reset deletes existing
application data.
