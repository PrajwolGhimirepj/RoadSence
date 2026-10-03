// Groups staff review and administrator account tools into expandable sections.
import "./StaffTools.css";
import "../Shared/Dashboards.css";
import PendingQueue from "../PendingQueue/PendingQueue";
import AdminPanel from "../AdminPanel/AdminPanel";


// Render the tool sections allowed for the signed-in staff account.
export default function StaffTools({ user }) {
  if (!["personnel", "admin"].includes(user?.Role)) return null;
  return (
    <div className="staff-tools">
      {user.Role === "personnel" && (
        <details>
          <summary>Review reports</summary>
          <PendingQueue />
        </details>
      )}
      {user.Role === "admin" && (
        <details>
          <summary>Manage accounts</summary>
          <AdminPanel user={user} />
        </details>
      )}
    </div>
  );
}
