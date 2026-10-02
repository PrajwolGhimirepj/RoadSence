import PendingQueue from "./PendingQueue";
import AdminPanel from "./AdminPanel";
import "./Dashboards.css";

export default function StaffTools({ user }) {
  if (!["personnel", "admin"].includes(user?.Role)) return null;
  return (
    <div className="staff-tools">
      <details>
        <summary>Review reports</summary>
        <PendingQueue />
      </details>
      {user.Role === "admin" && (
        <details>
          <summary>Manage accounts</summary>
          <AdminPanel user={user} />
        </details>
      )}
    </div>
  );
}
