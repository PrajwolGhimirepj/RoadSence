# Server tests

All automated checks and test fixtures live here. Server source files and SQL
migrations contain short file notes and function comments. JSON package files
remain valid JSON; their scripts point to the test locations below.

| Folder | Contents |
| --- | --- |
| `unit/` | Node tests with controlled fixtures and mocks; no live SQL or Cloudinary account required |
| `integration/` | SQL/API tests for signup, roles, reports, groups, timestamps, limits and retention |
| `browser/` | Playwright checks for signup, accounts, map controls, reporting and staff dashboards |
| `helpers/` | Shared OTP signup helper that captures verification mail within the test process |
| `fixtures/` | Demo admin/personnel account seeder, also called by database setup to preserve existing startup behavior |

Run commands from the repository root:

```sh
npm test --prefix server
npm run test:integration:all --prefix server
node server/tests/browser/staff.browser-check.js
```

Individual integration commands remain available: `test:integration`,
`test:staff`, `test:groups`, `test:time`, `test:protection`, `test:lifecycle`,
`test:accounts` and `test:signup`. For example:

```sh
npm run test:lifecycle --prefix server
```

Integration tests use the configured SQL database and remove their fixture
accounts and reports. The report CRUD integration test also uses Cloudinary
and removes its uploaded fixture asset. The combined integration command runs
suites sequentially because they share database migrations and cleanup.

Browser scripts require Playwright, either installed locally or supplied through
`PLAYWRIGHT_MODULE`. Staff, latest-feature and add-report checks use mocked API
responses; signup, accounts and report CRUD checks use the local API/database.
Signup helpers capture mail locally instead of sending verification emails.

`npm run db:seed-test --prefix server` runs the relocated account seeder. Database
setup imports that fixture module, so retain `tests/fixtures/` when packaging the
current server.
