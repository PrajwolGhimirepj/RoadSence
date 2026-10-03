Report visibility and retention
===============================

Signed-in citizens see pending community reports for 3 days from submission.
After that, pending reports are available only to personnel and admins, including
in the review queue. The owner no longer sees them on the map or in My reports.
Unknown submission dates do not qualify for community visibility. New duplicates
do not extend an original report's visibility window. Verified reports remain
visible; guests continue to see verified reports only.

Rejected reports disappear from maps immediately and remain in the owner's
history until 26 hours after rejection. They are then deleted automatically.
Legacy rejections without a review timestamp use their submission timestamp;
records with neither timestamp expire 26 hours after first detection. A separate
timestamp preserves their unknown submission/review dates.
The submission ledger remains intact so deletion cannot bypass rate limits.

Cleanup runs at startup, every minute while the server is running, and before
report API requests. Open maps and dashboards refresh every minute. Pending
reports are hidden, never deleted by expiry. The durations are defined in
`server/Reports/lifecycle.js`.
