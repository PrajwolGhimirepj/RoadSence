Report visibility and retention
===============================

Signed-in citizens see pending community reports for 3 days from submission.
After that, pending reports are available only to personnel and admins, including
in the review queue. The owner no longer sees them on the map or in My reports.
Unknown submission dates do not qualify for community visibility. New duplicates
do not extend an original report's visibility window. Verified reports remain
visible until resolved; guests see verified reports and recently resolved reports.

Personnel can view all verified report groups in Verified reports and mark a
group resolved. Only a currently verified original at the submitted revision can
be resolved. Its linked reports are resolved in the same transaction. Resolved
reports immediately leave the personnel queues and appear in each owner's
Resolved dashboard section for 24 hours, after which they are deleted.

Resolved reports remain visible on maps for 24 hours from Resolved_At, including
for guests and staff. At the 24-hour boundary they are excluded from map API
responses and physically deleted with their conditions and actions; open maps
reflect this on their next minute refresh. New reports do not attach to resolved groups. Before expiry, editing a resolved report
clears its resolution timestamp and submits it for review again.

Normal database setup preserves data and performs no migrations. Older schemas
require a separate database or an explicit development reset.

Rejected reports disappear from maps immediately and remain in the owner's
history until 24 hours after rejection. They are then deleted automatically with their conditions and actions.
Legacy rejections without a review timestamp use their submission timestamp;
records with neither timestamp expire 24 hours after first detection. A separate
timestamp preserves their unknown submission/review dates.
Review and resolution occur after submission, so both retention periods cover
the 24-hour submission-count window. Only personnel can change report status;
admins have read access. Archived_At is used for citizen account deletion, not
normal report expiry. See `docs/database-schema.md` for column explanations.

Cleanup runs at startup, every minute while the server is running, and before
report API requests. Open maps and dashboards refresh every minute. Pending
reports are hidden, never deleted by expiry. The durations are defined in
`server/Reports/lifecycle.js`.
