# Remaining Dikshya features on main

This supersedes the behavior differences in the earlier integration notes. Source branch: `Dikshya` at `5c5c2a3`. Main keeps its SQL schema, OTP signup, profile editing, image uploads and submission ledger.

## Reports and review

- A report accepts one or more of the six supported conditions. `Condition_Type` accepts an array or comma-separated string and returns a canonical comma-separated string. Legacy single-condition requests still work.
- New or edited reports link to the oldest open original within 100 metres sharing at least one condition. The map shows one marker per group and counts distinct reporters in that group. Existing reports are preserved without retroactively grouping historical records.
- The pending dashboard includes each original and expandable evidence for every linked report. Verification or rejection updates the whole group atomically and attempts an email to each report owner. SMTP failure does not undo the decision.
- Changes to group membership invalidate stale review revisions. New submissions linked to a verified original reopen the group as pending so new evidence is reviewed. Concurrent submissions cannot create two originals for the same matching location.
- Guests see only verified originals. Citizens also see recent community groups (48 hours) and groups they contributed to; staff see every non-rejected original.
- Rejections retain report records and review timestamps. They disappear from all map views but remain in the owner's **My reports** history. Previously deleted rejections cannot be recovered.
- An owner edit detaches that report from its previous group, resets its review and reevaluates nearby matches. Editing/deleting an original releases its children without deleting another person's evidence. Account deletion also preserves reports owned by other people. Submission limits still count rejected and deleted submissions.

`server/Database/report-groups.sql` runs at startup and through `npm run db:setup --prefix server`. It widens the condition field and adds the nullable original-report link, foreign key and index. Repeated migrations preserve data.

## Dashboards

Open the profile to use **My reports**, **Pending reports** (personnel/admin), or **Accounts** (admin). Personnel start on the review queue; admins start on accounts. These use Dikshya's card styles with main's API, error handling, deletion confirmation and profile editor. Review/submission/deletion changes refresh the map and report lists. My reports is loaded separately so linked reports and rejected history are not lost when the map groups or hides them.

## JSON account fallback

If SQL cannot connect at API startup, the default `ALLOW_JSON_FALLBACK=true` starts the account service using `server/data/accounts.json`. Set it to `false` to require SQL startup. `AUTH_STORE=json` explicitly selects local accounts; `USER_STORE_FILE` can override the path. SQL migration errors still stop startup.

JSON accounts support OTP signup, login, profile reads and profile edits. Passwords are bcrypt hashes; code expiry, attempts, resend cooldown and signup limits still apply. File writes use an exclusive lock and atomic replacement. The data directory is ignored by Git. If a process crashes while holding a lock, stop other processes using that store and remove its stale `.lock` file before restarting.

The fallback is an account store only. Reports and staff tools return a clear unavailable response until SQL is restored. Local signup creates citizens; it cannot grant staff roles. JSON and SQL session identities are distinct, and neither store imports or overwrites the other's accounts. Restart after SQL recovery to return to SQL; local accounts remain on disk and can be accessed again by explicitly choosing `AUTH_STORE=json`. SMTP configuration is still required for signup verification.

## Validation

- Lint and production build.
- Unit suite, including JSON signup/login/profile, OTP expiry/replay, concurrent file writes, exact passwords, staff escalation and cross-store session isolation.
- Live SQL suites: report groups, staff review, submission protection, report CRUD/Cloudinary, account roles, OTP signup and report timestamps. Fixtures are cleaned up; review/signup emails are mocked or disabled.
- Fixture browser checks: role dashboards, linked evidence, grouped decisions, map refresh, profile editing, deletion confirmation, multiple conditions, location selection and mobile layout.

Run `npm run test:groups --prefix server` for group lifecycle coverage. Browser checks are `node server/tests/browser/staff.browser-check.js` and `node server/tests/browser/add-report.browser-check.js`, with Playwright installed or `PLAYWRIGHT_MODULE` pointing to its module.
