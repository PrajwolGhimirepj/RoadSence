# Latest Dikshya feature integration

Historical notes: [the remaining-feature integration](dikshya-full-integration.md) now adds grouped reports, multiple conditions, verified-only guest maps, retained rejections, role dashboards and JSON account fallback.

Source: **5c5c2a305dc44e0b77c5fafbeeb51cd7c27554c0**, compared only with its parent. Applied to main at **9f2a0c6** without merging earlier branch commits or replacing main's schema/API.

## Behavior

- Six condition icons, severity rings, green verified markers, dashed community markers and popup labels use the source commit's assets/styles. Images, coordinates and review timestamps remain available.
- Guests and signed-in citizens see verified reports and community pending reports submitted within 48 hours. Signed-in citizens also see their own older pending reports. Staff see all non-rejected reports. Unknown historical dates do not qualify for the community window. Login/logout refreshes map visibility.
- Popups show the number of distinct people reporting the same condition within 100 metres. Main's independent report ownership and review lifecycle remain intact. Automatic duplicate linking and grouped reviews belonged to earlier Dikshya commits and are not imported; the count is labeled “Nearby reports by … people” accordingly.
- Login/signup add password visibility, Caps Lock feedback, automatic focus, Escape/backdrop dismissal and mobile spacing. Successful signup remembers the email; login can remember or forget it. Failed login clears/refocuses the password. Passwords retain their exact characters and are never remembered by the application. Main's staff login checkboxes, validation and editable profiles remain.
- The profile displays a countdown while submissions are paused. Rejected reports remain absent, preserving main's existing rejection/deletion behavior.

## Submission limits

| Rolling window | Existing accounts | Accounts under 24 hours old | Block after reaching limit |
| -------------- | ----------------- | --------------------------- | -------------------------- |
| 5 minutes      | 10                | 5                           | 2 hours                    |
| 1 hour         | 20                | 10                          | 2 hours                    |
| 24 hours       | 50                | 20                          | 6 hours                    |

The report reaching a limit succeeds; subsequent submissions return HTTP 429 with `Retry-After` and `seconds_left`. The longest triggered block wins. Retries do not extend a block. When a block expires while a rolling window is still full, submissions wait for that window to clear without starting another block. The countdown includes this remaining window time.

Checks and insertion run in one SQL transaction with a per-account application lock. A submission ledger keeps counts after reports are deleted or rejected. Edits retain main's ownership checks and do not count as new submissions.

## Migration and API

Startup and `npm run db:setup --prefix server` run the idempotent `server/Database/report-protection.sql`. It adds `Users.Created_At`, `Users.Report_Blocked_Until` and `Report_Submissions`. Existing account ages stay unknown and use normal limits. New accounts get UTC creation timestamps. The initial ledger backfill includes surviving reports from the preceding 24 hours; already-deleted historical submissions cannot be recovered. Expired ledger rows are pruned on that account's next successful submission; deleting an account removes its ledger rows.

Existing request field names remain unchanged. `GET /api/reports` accepts an optional bearer token for viewer-specific visibility and adds `Is_Mine` and `Reporter_Count`. `GET /api/reports/mine` remains owner-only. New authenticated `GET /api/reports/block-status` returns `{ blocked, seconds_left }`.

## Validation

```sh
npm run lint
npm run build
npm test --prefix server
npm run test:integration --prefix server
npm run test:staff --prefix server
npm run test:accounts --prefix server
npm run test:protection --prefix server
node server/tests/browser/latest.browser-check.js
node server/tests/browser/staff.browser-check.js
node server/tests/browser/accounts.browser-check.js
```

Browser scripts use Playwright, optionally located with `PLAYWRIGHT_MODULE`. The latest-feature and staff browser scripts use fixture responses; the account browser script checks the existing local testing accounts. SQL integration tests create and remove their own fixtures and disable review mail. The protection suite covers parallel submissions, both account ages, every rate window, non-extending blocks, rejection/deletion, migration reruns, visibility and immediate role revocation. Browser checks cover marker assets/tiers, countdown, auth controls, exact passwords, remembered email, dismissal and mobile layout.
