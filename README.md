# RoadSence

React/Vite road-condition map with an Express API and SQL Server storage.

## Run locally

1. Run `npm install` at the project root and `npm install --prefix server`.
2. Configure `server/.env` using `server/.env.example`. SQL Server must be running. Setup creates the database named by `DB_NAME` if it is missing; the SQL login needs permission to create databases for that first setup, plus permission to create/alter the application tables. If database creation is restricted, have an administrator create it first. Set a long random `JWT_SECRET`.
3. Run `npm run dev` from the project root. It starts the API and Vite together. The API automatically creates the missing database and all required tables before listening on port 5000. Vite proxies `/api` to port 5000. No manual SQL scripts are needed.

If SQL cannot connect at startup, JSON account fallback allows OTP signup, login and profile editing; reports and staff tools remain unavailable. Set `ALLOW_JSON_FALLBACK=false` to require SQL, or `AUTH_STORE=json` to explicitly use local accounts. See [fallback storage and recovery](docs/dikshya-full-integration.md#json-account-fallback).

For separate terminals, use `npm start --prefix server` for the API and `npm run dev:client` for Vite. To prepare only the database, use `npm run db:setup --prefix server`. Stop the combined development command with Ctrl+C to stop both servers.

Use **Add report** to open a report at your current location after logging in. If location access is unavailable, tap the map to choose a spot; you can also choose manually while GPS is loading. Double-clicking the map still opens a report at that spot. Check and adjust the pin in the form before submitting; nothing is saved until **Submit report**. Sign up with a user name, email and password, then enter the verification code sent to your email. Each report has one or more condition types, severity, description, map coordinates and an optional image. Open the avatar to edit your user name, email and profile image, and view your reports.

## Email notifications

Signup requires a six-digit email verification code before a user record or session is created. Codes expire after 10 minutes, allow five incorrect attempts, and can be resent after 60 seconds. A successful resend invalidates the previous code. SQL stores only keyed code hashes and enforces single use, including simultaneous signup requests. Requests are limited to five per email and 20 per connection IP per hour; the API uses the socket IP and does not trust client-supplied forwarding headers. Behind a proxy, that limit is shared by users of the proxy unless trusted proxy handling is explicitly configured. Old challenge records are removed on subsequent code requests. Existing accounts and automatically provisioned default staff accounts are unaffected.

SMTP must be configured for new signups; delivery failures leave the account uncreated and show a retry message. Mail is also sent to the report owner after staff verify a pending report. Report submission and rejection/deletion do not send email. Reviews succeed even if email fails; failed review emails are not queued or retried.

Set `MAIL_USER` to the sending Gmail address and `MAIL_PASS` to that account's Google App Password in `server/.env`. Enable 2-Step Verification and generate an App Password using [Google's instructions](https://support.google.com/accounts/answer/185833). A normal Google account password will not work. Restart the API after changing these values.

Run `npm run mail:check --prefix server` to check the configured SMTP connection and authentication without sending any email. A successful check does not guarantee inbox delivery. Gmail's `534 5.7.9` / `EAUTH` error means an App Password is required; check that it belongs to `MAIL_USER`. Review failures and skipped notifications appear in the API console.

The additive `server/Database/signup-otp.sql` migration runs at API startup (or with `npm run db:setup --prefix server`). For the mobile signup browser check, run `node server/tests/browser/signup.browser-check.js` with Playwright installed or `PLAYWRIGHT_MODULE` set; it captures OTP email locally and removes its fixture account afterward.

## Database and migration

`server/Database/setup.js` creates the configured database when missing, then runs `schema.sql` and all subsequent migrations to create these SQL Server tables. Setup also creates the default admin and two personnel accounts below, including their Admin/Personnel membership rows. Existing databases are reused without requiring database creation permissions:

| Table | Columns |
| --- | --- |
| `dbo.Users` | `User_ID` (identity PK), `UserName`, `Email` (unique), `Password` (bcrypt hash), `Profile_Image` (nullable), `Role`, computed `Permission_Level` (0 user, 1 personnel, 2 admin) |
| `dbo.Admin` | `User_ID` (PK/FK to Users), `Permission_Level` (constrained to 2) |
| `dbo.Personnel` | `User_ID` (PK/FK to Users), `Permission_Level` (constrained to 1) |
| `dbo.Reports` | `Report_ID` (identity PK), `User_ID` (FK to Users), `Latitude`, `Longitude`, `Description`, `Severity`, `Condition_Type`, `Image_Link` (nullable), review status and timestamps |

| Default email | Default password | Role |
| --- | --- | --- |
| `admin@gmail.com` | `admin@gmail.com4545` | Admin |
| `personal1@gmail.com` | `personal4545` | Personnel |
| `personal2@gmail.com` | `personal4545` | Personnel |

Passwords are stored as bcrypt hashes. Setup can be rerun safely: existing passwords and profiles are preserved, while missing accounts or staff membership rows are restored. A conflicting role causes setup to fail without changing any accounts. These known credentials are provisioned in production too; change the passwords or remove the accounts before exposing the service publicly. `npm run db:seed-test --prefix server` runs the same database setup and provisioning.

Coordinates are `DECIMAL(9,6)` with range constraints. Description is limited to 2,000 characters; user names to 100; image links to 2,048. Severity is Low, Moderate or High. Condition types are Pothole, Road Block, Flooding, Land Slide, Construction and Other.

Report submission and review timestamps use `DATETIMEOFFSET` with Nepal's `+05:45` offset. The `report-time.sql` startup migration converts existing UTC timestamps without changing their instant and preserves unknown dates as NULL. API timestamps remain ISO UTC strings; the UI displays them in `Asia/Kathmandu` with `Today` and `Yesterday` labels based on Nepal's calendar day and an `NPT` suffix. Submission rate-limit records remain in UTC. Run `npm run test:time --prefix server` to verify the migration against isolated SQL fixture tables.

When the Users table is first created, setup copies existing `dbo.[User]` IDs, names, normalized emails and password hashes. Setup leaves the old table intact and can be run repeatedly without resetting profiles or reports. Existing sessions using the old ID format need a new login. Staff migrations add roles, permission levels and separate staff membership tables. Email, password hash and profile stay in Users; Admin and Personnel link to that shared identity, avoiding duplicate credentials and preserving report ownership.

SQL is the source of truth. The old automatic `users.json` fallback has been removed so user IDs cannot diverge from report foreign keys. The existing JSON file and browser `roadConditions` data are left untouched; they are not automatically imported because browser reports have no verified owner. Those reports can be resubmitted after login.

Uploaded JPEG, PNG and WebP files (maximum 5 MB each) are stored in Cloudinary. The database stores their HTTPS URLs. Existing files under `server/Reports/uploads/` remain available through `/api/images/`; preserve that directory for legacy images. External HTTP(S) profile image URLs are also supported. Replaced/unlinked uploads are retained; automatic asset cleanup is not implemented.

## Cloudinary setup

In your Cloudinary console, find the product environment's cloud name and API credentials under Settings / API Keys. Add these values to `server/.env` and restart Express:

```dotenv
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

Both profile photos and road report photos use authenticated server-side uploads; no upload preset is required. Assets go into `roadsence/profiles` and `roadsence/reports`. The API secret must stay on the server: never use a `VITE_` prefix or commit your `.env` file. Missing configuration returns a clear upload error while other API features remain available.

## Code organization

- `server/Database/`: SQL schema and setup runner.
- `server/Authentication/`: authentication, sessions and profile handlers.
- `server/Reports/`: API route registration, report handlers, lifecycle cleanup and image uploads.
- `server/Reports/client/`: browser request functions and image-reading helpers. All application `fetch` calls are here; React components call these helpers. These browser modules never import SQL connection code or secrets.
- `server/tests/`: unit tests, SQL/API integration tests, browser checks, shared test helpers and demo-account fixtures. See [the test guide](server/tests/README.md) for commands and requirements.
- `shared/`: shared field validation and condition/severity choices.
- `src/Redux/slices/ReportsSlice.js`: shared report state for the map and profile.

## API

Request and response field names match the schema exactly. Password is accepted during signup/login but is never returned.

| Method | Route | Behavior |
| --- | --- | --- |
| POST | `/api/register/otp` | Validated `UserName`, `Email`, `Password`, optional `Profile_Image`; sends a code and returns `challenge_id`, `expires_in`, `retry_after` (202); creates no user |
| POST | `/api/register` | Same signup fields plus `Challenge_ID` and six-digit string `OTP`; verifies and consumes the code atomically with user creation; returns token and user |
| POST | `/api/login` | `Email`, `Password`, `AccountType` (`citizen` default, `personnel`, or `admin`); returns token and user including `Role` and `Permission_Level`; mismatched account types are rejected |
| GET / PUT | `/api/profile` | Read/update the signed-in user's `UserName`, `Email`, `Profile_Image` |
| GET | `/api/reports` | One marker per group; guests see verified reports only. Signed-in citizens also see recent (48-hour) community groups and their own groups; staff see all non-rejected groups |
| GET | `/api/reports/mine` | Signed-in user's individual reports, including linked reports and rejected history |
| GET | `/api/reports/block-status` | Signed-in user's reporting pause and remaining seconds |
| POST | `/api/reports` | Create a report; user ID comes from the token |
| PUT / DELETE | `/api/reports/:id` | Owner-only update/delete |
| POST | `/api/images` | Authenticated Cloudinary upload using `{ "image": "data:image/png;base64,...", "purpose": "profile" }`; purpose is `profile` or `report` (default); returns `Image_Link` and `Public_ID` |

Protected routes require `Authorization: Bearer <token>`. Report creation/update accepts `Latitude`, `Longitude`, `Description`, `Severity`, `Condition_Type`, and optional `Image_Link`. Client-supplied user IDs are ignored. SQL statements use bound parameters.

## Checks

```sh
npm run lint
npm run build
npm test --prefix server
npm run test:integration --prefix server
npm run test:staff --prefix server
npm run test:groups --prefix server
npm run test:accounts --prefix server
npm run test:signup --prefix server
npm run test:protection --prefix server
npm run test:lifecycle --prefix server
npm run test:integration:all --prefix server
```

The integration check uses the configured SQL database and Cloudinary account, creates uniquely named test users, reports and an image, verifies persistence and ownership through HTTP, and removes its test records and Cloudinary asset afterward. Signup tests capture mail in-process without sending real emails or bypassing verification. `test:signup` covers expiry, attempts, cooldown, rate limits, resend, mail failure, replay and concurrent registration. Unit tests mock Cloudinary and do not require its credentials.

For the optional browser check, run `node server/tests/browser/reports.browser-check.js` with Playwright installed (or `PLAYWRIGHT_MODULE` pointing to its module). It starts isolated API/Vite servers, checks signup, report validation/CRUD, profile editing, reload persistence and mobile profile layout, then removes its test data.

For production, serve the Vite build and proxy `/api` to Express. Keep database credentials and JWT secrets exclusively on the server.

## Staff review and administration

See [the selective Dikshya integration](docs/dikshya-integration.md) for staff roles, report review, nearby report detection, account management, optional emails and setup commands.

The [latest-commit integration](docs/dikshya-latest-integration.md) adds condition/status icons, 48-hour community visibility, authentication improvements and reporting limits. Its additive migration runs automatically at API startup. The [remaining-feature integration](docs/dikshya-full-integration.md) adds grouped reviews, multiple conditions, verified-only guest maps, retained rejection history, role dashboards and JSON account fallback. Submission counts survive rejection and deletion for rate-limit enforcement.

Database setup creates these default accounts automatically after creating/updating the application tables. Passwords are stored as bcrypt hashes. Setup can be rerun safely: existing passwords and profiles are preserved, and a conflicting role causes the seed to fail without changing any accounts. These credentials are also provisioned in production; change their passwords or remove the accounts before exposing the service publicly. To run setup manually, use `npm run db:setup --prefix server` (or `npm run db:seed-test --prefix server`).

| Login email | Testing password | Checkbox | Permission |
| --- | --- | --- | --- |
| `admin@gmail.com` | `admin@gmail.com4545` | Login as admin | 2 |
| `personal1@gmail.com` | `personal4545` | Login as personnel | 1 |
| `personal2@gmail.com` | `personal4545` | Login as personnel | 1 |

Only one checkbox can be selected. Leave both unchecked for a regular user (permission 0). After login, open your profile: personnel start on **Pending reports**; admins start on **Accounts** and can switch to **Pending reports**. Everyone can open **My reports**. The server checks the current database role, permission and staff membership on protected requests. Signup and profile updates cannot assign privileges. Use `npm run user:role --prefix server -- <email> <citizen|personnel|admin>` to change roles and membership atomically.

The optional `node server/tests/browser/accounts.browser-check.js` checks these seeded accounts through the real API, including checkbox selection, mobile layout, login failures, dashboard visibility and reload persistence. It uses the same `PLAYWRIGHT_MODULE` setting as the other browser checks.
