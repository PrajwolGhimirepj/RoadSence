# RoadSense feature list

RoadSense is a road-condition reporting application with an interactive map, citizen accounts, personnel review tools, and administrator account management. This inventory describes the current source code, reviewed on 3 October 2026. Features that exist only in the API or are not exposed by the current interface are identified explicitly.

## 1. Account roles and access

| Capability                                 | Guest          | Citizen                                | Personnel          | Administrator      |
| ------------------------------------------ | -------------- | -------------------------------------- | ------------------ | ------------------ |
| Browse verified road reports               | Yes            | Yes                                    | Yes                | Yes                |
| Browse pending community reports           | No             | Within the three-day visibility window | All pending groups | All pending groups |
| Use current-location and recenter controls | Yes            | Yes                                    | Yes                | Yes                |
| Submit a road report                       | Login required | Yes, subject to reporting limits       | No                 | No                 |
| View My reports dashboard                  | No             | Yes                                    | No                 | No                 |
| Edit own profile                           | No             | Yes                                    | Yes                | Yes                |
| Review and verify or reject report groups  | No             | No                                     | Yes                | No                 |
| List and delete eligible accounts          | No             | No                                     | No                 | Yes                |

- Public registration creates citizen accounts.
- Personnel and administrators use dedicated account-type options at login.
- Dashboard tabs depend on the signed-in role: citizens have **My reports**, personnel have **Pending reports**, and administrators have **Accounts** only.
- Server-side role checks use the current database role. Signup and profile editing cannot grant staff privileges.

## 2. Interactive road-condition map

- **Street map:** A Leaflet map displays OpenStreetMap tiles, with panning and zooming. The initial fallback center is Kathmandu.
- **Current location:** Browser geolocation locates the user and displays an animated location marker. Its popup shows the reported accuracy in metres.
- **Recenter:** Users can request their location again and move the map back to it. The map adjusts its view to the reported accuracy.
- **Location feedback:** Messages explain denied permission, unavailable location services, and lookup timeouts.
- **Condition markers:** Reports use icons for potholes, road blocks, flooding, landslides, construction, and other conditions.
- **Visual status indicators:** Marker rings, badges, and popup labels distinguish verified reports, community reports, the user's pending reports, and reports awaiting staff review. Pending marker rings reflect severity.
- **Report popups:** Each popup shows the condition types, severity, description, report ID, coordinates, optional photo, review status, and available submission/review timestamps.
- **Reporter counts:** Grouped markers show how many distinct people reported the issue when there is more than one reporter.
- **Grouped display:** A report group appears as one map marker instead of a separate marker for each linked submission.
- **Automatic refresh:** The map reloads report data approximately every minute and after relevant report or authentication changes.
- **Guest browsing:** Visitors can inspect verified reports without creating an account.

Satellite tile support is present in the map code, but the current interface has no street/satellite switch. See section 13.

## 3. Registration, email verification, and login

### Registration

- Register using a user name, email address, and password.
- Validate user names of 1–100 characters, email format, and passwords of at least eight characters and at most 72 UTF-8 bytes.
- Normalize email addresses by trimming whitespace and converting them to lowercase.
- Show field-specific validation errors and direct focus to invalid fields.
- Detect an already registered email and guide the user to login.
- Show or hide the password with the password visibility control.

### Email verification

- Send a six-digit verification code before creating the account.
- Require successful code verification before creating an account and signed-in session.
- Expire codes after 10 minutes and allow at most five incorrect attempts.
- Allow code resending after a 60-second cooldown, with a visible countdown.
- Invalidate the previous code after a successful resend.
- Allow users to return to their registration details from the verification screen.
- Limit verification requests to five per email and 20 per connection IP per hour.
- Store keyed code hashes in SQL and consume verification challenges atomically to prevent reuse and concurrent duplicate registration.
- Show delivery failures with retry guidance; a failed email delivery does not create an account.

### Login and session handling

- Log in using email and password.
- Select **Login as personnel** or **Login as admin**; only one staff option can be selected. Leaving both unchecked selects citizen login.
- Reject login when the selected account type does not match the account.
- Optionally remember the email address for later login. This preference does not remember the password.
- Automatically sign in after successful registration.
- Restore a saved session on page reload by fetching the current profile.
- Use signed, expiring JWT sessions, with a default lifetime of seven days unless configured otherwise.
- Clear invalid saved sessions and provide feedback if a session cannot be restored.
- Log out through the map controls, clearing the stored session and current account state.
- Switch between login and signup dialogs, or dismiss them using Cancel, the close button, Escape, or the overlay.

## 4. Profile management

- Open and close the profile panel from the avatar.
- Display the account's user name, email, and profile photo, with a default avatar when no photo is set.
- Edit the user name and email address.
- Set a profile photo using an HTTP(S) image URL or a device upload.
- Preview, replace, or remove the profile photo.
- Validate profile fields and show save progress and errors.
- Update the displayed profile and locally saved account information after a successful save.
- Access the role-specific dashboards from the expanded profile panel.

## 5. Creating road reports

### Choosing a location

- Citizens can use **Add report** to start a report at their current location.
- Guests attempting to report are prompted to log in.
- If geolocation fails, the app asks the user to tap the map to choose the issue's location.
- Users can select a point manually while location lookup is still running.
- Double-clicking the map also opens a report draft at that point.
- The report form includes a location preview map with an adjustable pin.
- Tap the preview map or drag the pin to refine the coordinates before submission.
- Display latitude and longitude to six decimal places.

### Report details

| Field           | Supported values or behavior                                                  |
| --------------- | ----------------------------------------------------------------------------- |
| Condition types | One or more of Pothole, Road Block, Flooding, Land Slide, Construction, Other |
| Severity        | Low, Moderate, High                                                           |
| Description     | Required text, 1–2,000 characters after trimming                              |
| Latitude        | A number between -90 and 90                                                   |
| Longitude       | A number between -180 and 180                                                 |
| Photo           | One optional image                                                            |

- Select multiple conditions using toggleable chips and one severity level using the severity controls.
- Validate required details before saving, with matching validation on the server.
- Keep the report as an unsaved draft until **Submit report** is selected; Cancel closes the form.
- Show image-reading and saving progress, disable conflicting actions, and display submission errors in the form.
- Assign report ownership from the authenticated session rather than accepting a client-supplied owner.
- Create reports with a pending review status and persist them in SQL Server.
- Refresh shared report data after successful submission.

### Photo evidence

- Choose an existing image from the device.
- Open a live camera preview, preferring the rear-facing camera when available.
- Capture a photo directly in the report form or cancel camera capture.
- Preview, replace, and remove the selected photo before saving.
- Stop the camera stream when capture ends or the form closes.
- Explain unsupported cameras, denied camera access, and capture failures.
- Accept JPEG, PNG, and WebP images up to 5 MB each.
- Upload images through the authenticated server to Cloudinary and store the resulting HTTPS URL.
- Preserve a successfully uploaded image URL if report saving fails, so retrying does not upload it again.

## 6. Report grouping and duplicate handling

- Automatically link a new report to an existing pending or verified original within 100 metres when they share at least one condition type.
- Choose the oldest matching original by report ID when multiple originals qualify.
- Preserve each linked report's owner, description, severity, photo, coordinates, and submission time.
- Display one map marker for the group, with a count of distinct reporters.
- Show the linked original's report ID in the citizen's report history.
- Present the original and linked evidence together in the staff review queue.
- Reopen the whole group as pending when new evidence is linked, including previously verified groups.
- Apply a staff review decision to every report in the group.
- Use group revisions and transactional updates to reject review decisions based on outdated evidence or membership.
- Release linked reports when their original is edited or deleted, preserving surviving reports as independent records.
- Keep the original submission time as the basis for a group's community visibility; new linked reports do not extend that window.

## 7. Report status, visibility, and retention

| Status   | Map visibility                                                                                                      | Citizen history                                                                             | Staff handling                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Pending  | Signed-in citizens see groups whose original was submitted within the last three days; staff see all pending groups | Own pending submissions remain visible for three days from their individual submission time | Remain available for review after the citizen visibility window ends |
| Verified | Visible to guests and all signed-in roles                                                                           | Own verified submissions remain visible                                                     | Can return to pending when new evidence is linked                    |
| Rejected | Hidden from every map immediately | Own rejected submissions remain for 24 hours after rejection | Physically deleted with conditions and actions after 24 hours |
| Resolved | Visible for 24 hours after resolution | Own resolved submissions remain for the same 24 hours | Leave queues immediately; physically deleted with conditions and actions after 24 hours |

- Label reports as **Waiting for review**, **Verified by road personnel**, or **Rejected by road personnel**.
- Show submission and review timestamps when known.
- Display times in Nepal time (`Asia/Kathmandu`) with an `NPT` suffix and **Today** or **Yesterday** labels where applicable.
- Store report submission/review times using Nepal's `+05:45` offset while returning API timestamps as ISO UTC strings.
- Hide expired pending reports from citizen maps and My reports without deleting them.
- Treat pending reports with unknown submission dates as ineligible for community visibility.
- Delete expired rejected and resolved reports at server startup, every minute, and before report API requests.
- For older rejected records without a review date, use the submission date for retention; if both dates are unknown, use a separately recorded first-detection time.
- Retain report rows throughout the 24-hour submission-count window, including rejected and linked reports.

## 8. Citizen dashboard and reporting limits

### My reports

- List the citizen's individual submissions, including linked reports and retained rejection history, subject to the visibility rules above.
- Show the number of currently listed submissions.
- Display report ID, conditions, severity, description, optional evidence photo, status, and available timestamps.
- Explain when a submission is linked to a nearby report and reviewed with it.
- Provide a manual Refresh button and automatic refresh approximately every minute.
- Show loading, empty, and error states.
- Display a reporting-pause notice with the remaining waiting time when the account is temporarily blocked from submitting.

### Submission limits

The server counts submissions in rolling windows. New accounts are accounts created less than 24 hours ago.

| Rolling window | Established account threshold | New account threshold | Pause applied on reaching threshold |
| -------------- | ----------------------------- | --------------------- | ----------------------------------- |
| Five minutes   | 10 reports                    | 5 reports             | Two hours                           |
| One hour       | 20 reports                    | 10 reports            | Two hours                           |
| 24 hours       | 50 reports                    | 20 reports            | Six hours                           |

- Accept the submission that reaches a threshold, then pause further submissions.
- Use the longest applicable pause if more than one threshold is reached.
- Continue enforcing a full rolling window even if the stored pause has expired.
- Return the remaining wait and an HTTP `Retry-After` header for blocked submissions.
- Serialize submission checks so simultaneous requests cannot bypass the limits.
- Count all retained Reports rows, including rejected and linked reports, by User_ID and original Created_At. Citizens cannot delete reports through the API. Cleanup preserves every report in the 24-hour counting window.

## 9. Personnel report review dashboard

- Open the **Pending reports** dashboard and see the current count of pending original report groups.
- Review groups in report-ID order, including older pending reports hidden from citizen views.
- Inspect the original reporter's name, description, conditions, severity, coordinates, submission time, and photo.
- Expand linked reports to inspect each reporter's evidence and details.
- Open evidence images in a separate browser tab.
- Choose **Verify group** or **Reject group** to review the original and every linked report together.
- Record the reviewer, review time, status, and revised version of each report.
- Refresh shared map/dashboard data after a successful review.
- Detect an already changed, reviewed, or deleted group; show a conflict message and refresh the queue.
- Provide manual and periodic refresh, loading states, errors, and an empty-queue message.

## 10. Administrator account management

- Open the **Accounts** dashboard, which is the administrator's default tab.
- List registered SQL accounts with user name, email, role, and report count.
- Show the total number of listed accounts and provide manual and periodic refresh.
- Disable citizen accounts and hide their reports using `Archived_At`; physically delete personnel accounts while retaining review history with an unknown reviewer.
- Require an in-interface confirmation showing the number of reports affected before deletion.
- Prevent deletion of the signed-in administrator's own account and of any administrator account.
- Preserve reports owned by other users by detaching them from deleted originals and updating affected group revisions.
- Remove deleted account reports from shared client state and display success or failure feedback.

Staff provisioning is available through a maintenance command, not through the Accounts dashboard. See section 12.

## 11. Notifications and interface behavior

- Show transient success, information, warning, and error banners for authentication, location lookup, report submission, profile updates, review decisions, and account deletion.
- Automatically dismiss notification banners after approximately three seconds.
- Show validation errors beside relevant authentication fields and within profile/report forms.
- Use loading and saving labels and disable conflicting actions while operations are in progress.
- Provide responsive layouts for the map controls, authentication panels, and profile/dashboard areas.
- Include accessible labels, dialog roles, validation alerts, button state indicators, and keyboard interactions in supported controls.
- Send signup verification codes through configured Gmail SMTP.
- After either verification or rejection of a report group, attempt an email notification for each affected report's owner. Linked-report emails identify the original report.
- Complete staff review even if notification email fails; log delivery failures. Failed review emails are not queued for retry.
- Report submission and deletion do not trigger email notifications.

## 12. Storage, access controls, and operational support

### Persistent storage and setup

- Use seven SQL Server application tables: Users, Admin, Personnel, Reports, Report_Conditions, Report_Actions, and Signup_Challenges. See [database schema notes](database-schema.md).
- Create the configured database and final schema at startup when permissions allow, or through the database setup command.
- Create missing tables directly from schema.sql; normal setup preserves existing data and seeds missing default staff accounts.
- No migrations are performed. Use a new database or npm run db:reset --prefix server to discard application data and recreate an older development schema.
- Provision one default administrator and two default personnel accounts during setup while preserving existing passwords and profiles. Setup rejects conflicting roles.
- Provision separate staff accounts with `ROADSENSE_ACCOUNT_PASSWORD` and `npm run account:create --prefix server -- <admin|personnel> <email> <name>`; existing accounts do not change roles.

### Account fallback mode

- Support local JSON accounts when SQL initialization encounters a permitted connection failure, unless fallback is disabled.
- Allow explicitly selecting JSON account storage through configuration.
- Keep signup with email verification, login, and profile editing available in fallback mode.
- Disable reports and staff tools in fallback mode and display an explanatory message.
- Distinguish JSON sessions from SQL sessions to avoid treating unrelated account IDs as the same identity.
- Require an API restart after SQL connectivity is restored to reconnect from automatic fallback.

### Image storage

- Store profile and report uploads in separate Cloudinary folders.
- Validate image format, file signature, upload purpose, and size on the server.
- Require authentication for image uploads and keep Cloudinary credentials on the server.
- Use Cloudinary exclusively for uploaded image storage and delivery.
- Return clear configuration and upload errors when image storage is unavailable.
- Retain replaced or unlinked uploaded assets; automatic asset cleanup is not implemented.

### Access and data protection

- Store passwords as bcrypt hashes and omit passwords/hashes from public session responses.
- Verify bearer-token signatures, expiry, and account-store compatibility.
- Enforce staff privileges on protected server routes using the current Users.Role value.
- Restrict report editing and deletion to the owner; creation and editing additionally require a citizen role.
- Use bound SQL parameters for user-supplied report and account data.
- Validate report fields and image links through shared client/server rules.
- Use transactional updates for group membership, review decisions, account deletion, and submission limits.

### Development and maintenance tools

- Start the API and Vite development client together, or run them separately.
- Build the production frontend and preview the built application.
- Run linting, unit tests, SQL/API integration tests, and optional browser checks.
- Provide dedicated checks for accounts, signup, staff review, grouping, reporting limits, lifecycle behavior, and report timestamps.
- Check SMTP connectivity and authentication using `npm run mail:check --prefix server` without sending mail.

## 13. Implemented capabilities without current interface controls

| Capability             | Current implementation and limitation                                                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Edit an owned report   | The API, client helper, and report form support updates. Editing resets the report to pending and recalculates its grouping. The current popup and My reports dashboard do not render an Edit control. |
| Delete an owned report | The API and client helper support owner-only deletion and group detachment. The current popup and My reports dashboard do not render a Delete control.                                                 |
| Satellite map layer    | The map supports Esri imagery and Redux contains a street/satellite toggle action. No current control dispatches that action, so the visible map defaults to street tiles.                             |
| Change account roles   | A server maintenance command updates Users.Role. There is no role-editing control in the administrator dashboard.                                                                      |

## 14. Source references

This inventory follows current code where older documentation differs, especially the three-day community visibility window, 24-hour rejected/resolved retention, citizen-only report submission, and personnel-only decisions.

- [Map and geolocation](../src/Components/Map/Map.jsx)
- [Report markers and popups](../src/Components/popcard/PopCard.jsx)
- [Report form and camera](../src/Components/Form/Form.jsx)
- [Location picker](../src/Components/Form/ReportLocationPicker.jsx)
- [Login](../src/Authentication/Login/Login.jsx) and [signup](../src/Authentication/Signup/Signup.jsx)
- [Profile management](../src/Authentication/Profile/Profile.jsx)
- [Role dashboards](../src/Dashboards/AccountDashboard/AccountDashboard.jsx), [My reports](../src/Dashboards/MyReports/MyReports.jsx), [review queue](../src/Dashboards/PendingQueue/PendingQueue.jsx), and [account management](../src/Dashboards/AdminPanel/AdminPanel.jsx)
- [Report API routes](../server/Reports/routes.js), [report handlers](../server/Reports/controller.js), and [grouping](../server/Reports/groups.js)
- [Lifecycle rules](../server/Reports/lifecycle.js), [reporting limits](../server/Reports/protection.js), and [staff review](../server/Reports/review.js)
- [Signup verification](../server/Authentication/signupOtp.js), [account storage selection](../server/Authentication/storage.js), and [mail delivery](../server/Mail/mailer.js)
- [Image uploads](../server/Reports/images.js), [field validation](../shared/schema.mjs), and [Nepal time formatting](../shared/report-time.mjs)
- [Setup and running the app](../README.md) and [test guide](../server/tests/README.md)
