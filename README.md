# RoadSence

React/Vite road-condition map with an Express API and SQL Server storage.

## Run locally

1. Run `npm install` at the project root and `npm install --prefix server`.
2. Configure `server/.env` using `server/.env.example`. The SQL Server database named by `DB_NAME` must already exist, and its login needs permission to create tables. Set a long random `JWT_SECRET`.
3. Run `npm run db:setup --prefix server` to create/migrate the tables, or run `npm start --prefix server`, which also performs this setup before listening on port 5000.
4. In another terminal, run `npm run dev`. Vite proxies `/api` to port 5000.

Double-click the map to create a report. Sign up with a user name, email and password. Each report has one condition type, severity, description, map coordinates and an optional image. Owners can edit/delete their reports from map popups. Open the avatar to edit your user name, email and profile image, and view your reports.

## Database and migration

`server/Database/schema.sql` creates these SQL Server tables:

| Table | Columns |
| --- | --- |
| `dbo.Users` | `User_ID` (identity PK), `UserName`, `Email` (unique), `Password` (bcrypt hash), `Profile_Image` (nullable), `Role`, computed `Permission_Level` (0 user, 1 personnel, 2 admin) |
| `dbo.Admin` | `User_ID` (PK/FK to Users), `Permission_Level` (constrained to 2) |
| `dbo.Personnel` | `User_ID` (PK/FK to Users), `Permission_Level` (constrained to 1) |
| `dbo.Reports` | `Report_ID` (identity PK), `User_ID` (FK to Users), `Latitude`, `Longitude`, `Description`, `Severity`, `Condition_Type`, `Image_Link` (nullable), review status and timestamps |

Coordinates are `DECIMAL(9,6)` with range constraints. Description is limited to 2,000 characters; user names to 100; image links to 2,048. Severity is Low, Moderate or High. Condition types are Pothole, Road Block, Flooding, Land Slide, Construction and Other.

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
- `server/Reports/`: API route registration, report handlers, image uploads and integration checks.
- `server/Reports/client/`: browser request functions and image-reading helpers. All application `fetch` calls are here; React components call these helpers. These browser modules never import SQL connection code or secrets.
- `shared/`: shared field validation and condition/severity choices.
- `src/Redux/slices/ReportsSlice.js`: shared report state for the map and profile.

## API

Request and response field names match the schema exactly. Password is accepted during signup/login but is never returned.

| Method | Route | Behavior |
| --- | --- | --- |
| POST | `/api/register` | `UserName`, `Email`, `Password`, optional `Profile_Image`; returns token and user |
| POST | `/api/login` | `Email`, `Password`, `AccountType` (`citizen` default, `personnel`, or `admin`); returns token and user including `Role` and `Permission_Level`; mismatched account types are rejected |
| GET / PUT | `/api/profile` | Read/update the signed-in user's `UserName`, `Email`, `Profile_Image` |
| GET | `/api/reports` | Verified reports for guests; optional bearer token also includes own/recent community reports (all non-rejected reports for staff) |
| GET | `/api/reports/mine` | Signed-in user's reports |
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
npm run test:accounts --prefix server
npm run test:protection --prefix server
```

The integration check uses the configured SQL database and Cloudinary account, creates uniquely named test users, reports and an image, verifies persistence and ownership through HTTP, and removes its test records and Cloudinary asset afterward. Unit tests mock Cloudinary and do not require its credentials.

For the optional browser check, run `node server/Reports/browser-check.js` with Playwright installed (or `PLAYWRIGHT_MODULE` pointing to its module). It starts isolated API/Vite servers, checks signup, report validation/CRUD, profile editing, reload persistence and mobile profile layout, then removes its test data.

For production, serve the Vite build and proxy `/api` to Express. Keep database credentials and JWT secrets exclusively on the server.

## Staff review and administration

See [the selective Dikshya integration](docs/dikshya-integration.md) for staff roles, report review, nearby report detection, account management, optional emails and setup commands.

The [latest-commit integration](docs/dikshya-latest-integration.md) adds condition/status icons, 48-hour community visibility, authentication improvements and reporting limits. Its additive migration runs automatically at API startup. Rejected reports are deleted as on main, while submission counts survive deletion for rate-limit enforcement.

For the requested local testing accounts, run `npm run db:seed-test --prefix server`. It runs the migrations and creates missing accounts with bcrypt passwords. Rerunning preserves existing passwords and profiles, and a conflicting role rolls back the seed. This command is disabled when `NODE_ENV=production`; normal startup does not recreate test accounts.

| Login email | Testing password | Checkbox | Permission |
| --- | --- | --- | --- |
| `admin@gmail.com` | `admin@gmail.com4545` | Login as admin | 2 |
| `personal1@gmail.com` | `personal4545` | Login as personnel | 1 |
| `personal2@gmail.com` | `personal4545` | Login as personnel | 1 |

Only one checkbox can be selected. Leave both unchecked for a regular user (permission 0). After login, open your profile: personnel can verify/reject reports under **Review reports**; admins also have **Manage accounts**. The server checks the current database role, permission and staff membership on protected requests. Signup and profile updates cannot assign privileges. Use `npm run user:role --prefix server -- <email> <citizen|personnel|admin>` to change roles and membership atomically.

The optional `node server/Authentication/accounts.browser-check.js` checks these seeded accounts through the real API, including checkbox selection, mobile layout, login failures, dashboard visibility and reload persistence. It uses the same `PLAYWRIGHT_MODULE` setting as the other browser checks.
