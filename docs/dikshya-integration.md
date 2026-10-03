# Selective integration from Dikshya

Historical notes: [the remaining-feature integration](dikshya-full-integration.md) supersedes the differences below, including grouping, guest visibility, rejection retention and dashboard layout.

For current report visibility, authentication controls and submission limits, see [the latest commit integration](dikshya-latest-integration.md). Main's later rejection fix deletes rejected reports; the retention/visibility descriptions below describe the original integration only.

Source: `Dikshya` at `5882101`. Destination baseline: `main` at `3a4b2be`.
This is a feature port, not a wholesale Git merge. Dikshya's worktree and its uncommitted changes are untouched.

## Added features

| Feature from Dikshya | Integration with main |
| --- | --- |
| Citizen, personnel and admin roles | Added `Role` and numeric `Permission_Level` to main's `dbo.Users`, with separate linked Admin and Personnel tables. Existing and new accounts default to citizen (0). Staff endpoints check the current database role and staff membership, including when using older session tokens. |
| Pending review queue | Personnel and admins can verify or reject reports from expandable tools below the existing profile's My reports section. Images, coordinates, severity and reporter name are shown. |
| Report review status | Main's existing map popups and profile report cards show Pending, Verified or Rejected and available timestamps. |
| Nearby duplicate detection | Reviewers see the count of other non-rejected reports of the same condition within 100 metres. Each report is reviewed independently. |
| Admin accounts dashboard | Lists account names, emails, roles and report counts. Deletion requires an explicit UI confirmation and atomically removes that account's reports. Admin accounts and the current account are protected. Reports reviewed by a deleted member of staff remain intact. |
| Review emails | Optional Gmail notifications to the report owner after a review succeeds. Mail failure does not undo the decision. |

Main's authentication, exact-password handling, SQL storage, validation, Cloudinary uploads, editable profile, map controls, report ownership checks and existing report visibility remain in place. No JSON fallback, replacement schema or duplicate My reports dashboard was imported. A subsequent testing-account update adds admin/personnel login checkboxes and an explicit test-account seed command (see README). Existing disabled popup edit/delete buttons remain disabled.

Dikshya's verified-only public map and automatic duplicate grouping were intentionally not adopted: those would change main's immediate report visibility and independent report lifecycle. Pending and rejected reports remain visible with their status. Rejection records a review decision; it does not remove a report from the map.

Additional safeguards: reviews require the revision shown in the queue, so an outdated review cannot approve changed evidence. Owner edits reset review status to Pending and clear the previous reviewer/timestamp. Ordinary signup/profile requests cannot grant roles.

## Setup

The existing startup migration also runs `server/Database/staff.sql` and `server/Database/accounts.sql`. They add columns, constraints and staff membership tables, preserving existing users and reports. Existing staff roles are backfilled into the corresponding membership tables. Historical report creation dates remain unknown (`NULL`); new reports receive UTC timestamps. The migration can also be run explicitly:

```sh
npm run db:setup --prefix server
```

Register staff accounts normally, then assign roles locally using your own email addresses:

```sh
npm run user:role --prefix server -- your-staff-email@example.com personnel
npm run user:role --prefix server -- your-admin-email@example.com admin
```

Choose the matching checkbox when logging in and open the profile to see the tools. Use `citizen` with the same command to revoke staff privileges. This command updates both role and membership in one transaction. No existing account is automatically promoted. Database setup automatically creates the default admin and two personnel accounts listed in the README, without resetting existing passwords or profiles. These default credentials are provisioned in production too; change their passwords or remove them before exposing the service publicly.

For optional review emails, set `MAIL_USER` and `MAIL_PASS` (Gmail app password) in `server/.env`, then restart the API. Leave either empty to disable mail. Delivery is best effort and has no background retry queue. No mail is sent by the integration checks.

## API additions

| Method | Route | Access |
| --- | --- | --- |
| GET | `/api/reports/pending` | Personnel or admin |
| PATCH | `/api/reports/:id/status` | Personnel or admin; body `{ "Status": "Verified", "Revision": 0 }` (or Rejected); returns 409 if changed, reviewed or deleted |
| GET | `/api/admin/users` | Admin |
| DELETE | `/api/admin/users/:id` | Admin; deletes a non-admin account and its owned reports |

Existing user responses now include `Role` and `Permission_Level`. Login accepts `AccountType` (`citizen`, `personnel`, `admin`); omission means regular user login. Report responses additionally include `Status`, `Created_At`, `Reviewed_At` and `Revision`. Existing field names and endpoints are preserved.

## Validation

```sh
npm run lint
npm run build
npm test --prefix server
npm run test:integration --prefix server
npm run test:staff --prefix server
```

The original integration suite checks SQL/Cloudinary, credentials, profiles, ownership and report CRUD. The staff suite checks role escalation protection, immediate revocation, proximity matching, concurrent/stale review protection, owner edits, migration reruns and account-deletion protections. Both use uniquely named fixtures and remove their own records. Unit tests mock mail delivery.

For the additional browser check, run `node server/tests/browser/staff.browser-check.js` with Playwright installed, or set `PLAYWRIGHT_MODULE` to an external Playwright module path. It starts its own Vite instance and uses fixture API responses, covering profile editing, role-based tools, verification/rejection, errors, deletion confirmation, map state updates and mobile layout without modifying live data.

Validation completed: lint, production build, all 10 unit tests, both live integration suites and the browser check passed. Live integration applied the additive migration to the configured local database; test records and the original suite's test Cloudinary asset were cleaned up. Staff roles were granted only to temporary fixtures. Real accounts were not promoted, and review emails were not sent during checks.
