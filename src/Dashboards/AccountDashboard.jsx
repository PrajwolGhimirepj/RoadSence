import { useState } from "react";
import MyReports from "./MyReports";
import PendingQueue from "./PendingQueue";
import AdminPanel from "./AdminPanel";
import "./Dashboards.css";

export default function AccountDashboard({ user }) {
  const staff = ["personnel", "admin"].includes(user.Role);
  const tabs = [...(user.Role === "citizen" ? ["My reports"] : []), ...(staff ? ["Pending reports"] : []), ...(user.Role === "admin" ? ["Accounts"] : [])];
  const [selected, setSelected] = useState(user.Role === "admin" ? "Accounts" : staff ? "Pending reports" : "My reports");
  const active = tabs.includes(selected) ? selected : tabs[0];
  if (user.Account_Store === "json") return <p className="profile-guest-note">Your account is available. Reports and staff tools are temporarily unavailable while the report service is offline.</p>;
  return (
    <div className="account-dashboard">
      <nav className="dashboard-tabs" aria-label="Account dashboards">
        {tabs.map((tab) => <button type="button" key={tab} aria-current={active === tab ? "page" : undefined} onClick={() => setSelected(tab)}>{tab}</button>)}
      </nav>
      {active === "My reports" && <MyReports />}
      {active === "Pending reports" && <PendingQueue />}
      {active === "Accounts" && <AdminPanel user={user} />}
    </div>
  );
}
