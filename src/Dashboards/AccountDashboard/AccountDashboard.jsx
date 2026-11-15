// Selects the profile dashboard tabs available to the signed-in account role.
import "./AccountDashboard.css";
import "../Shared/Dashboards.css";
import MyReports from "../MyReports/MyReports";
import PendingQueue from "../PendingQueue/PendingQueue";
import AdminPanel from "../AdminPanel/AdminPanel";
import { useState } from "react";
// Render citizen reports, personnel review, or administrator account management.
export default function AccountDashboard({ user }) {
  const tabs = { citizen: ["My reports", "Resolved"], personnel: ["Pending reports", "Verified reports"],
     admin: ["Accounts"] }[user.Role] || [];
  const [selected, setSelected] = useState(null);
  const active = tabs.includes(selected) ? selected : tabs[0];
  if (user.Account_Store === "json") return <p className="profile-guest-note">
    Your account is available. Reports and staff tools are temporarily unavailable while the report
     service is offline.</p>;
  return (
    <div className="account-dashboard">
      <nav className="dashboard-tabs" aria-label="Account dashboards">
        {tabs.map((tab) => <button key={tab} type="button"
         aria-current={active === tab ? "page" : undefined} onClick={() => setSelected(tab)}>{tab}</button>)}
      </nav>
      {active === "My reports" && <MyReports key="active" />}
      {active === "Resolved" && <MyReports key="resolved" resolved />}
      {active === "Pending reports" && <PendingQueue key="pending" />}
      {active === "Verified reports" && <PendingQueue key="verified" verified />}
      {active === "Accounts" && <AdminPanel user={user} />}
    </div>
  );
}
