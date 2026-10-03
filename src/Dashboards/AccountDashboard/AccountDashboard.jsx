// Selects the profile dashboard tabs available to the signed-in account role.
import "./AccountDashboard.css";
import "../Shared/Dashboards.css";
import MyReports from "../MyReports/MyReports";
import PendingQueue from "../PendingQueue/PendingQueue";
import AdminPanel from "../AdminPanel/AdminPanel";


// Render citizen reports, personnel review, or administrator account management.
export default function AccountDashboard({ user }) {
  const active = { citizen: "My reports", personnel: "Pending reports", admin: "Accounts" }[user.Role];
  if (user.Account_Store === "json") return <p className="profile-guest-note">Your account is available. Reports and staff tools are temporarily unavailable while the report service is offline.</p>;
  return (
    <div className="account-dashboard">
      <nav className="dashboard-tabs" aria-label="Account dashboards">
        {active && <button type="button" aria-current="page">{active}</button>}
      </nav>
      {active === "My reports" && <MyReports />}
      {active === "Pending reports" && <PendingQueue />}
      {active === "Accounts" && <AdminPanel user={user} />}
    </div>
  );
}
