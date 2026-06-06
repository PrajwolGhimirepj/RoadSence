import "./SideBar.css";

const SideBar = () => {
  return (
    <div className="side-bar">
      <h2>Road Condition Reporter</h2>
      <p>Report and view road conditions in your area.</p>
      <ul>
        <li>Click on the map to add a new condition.</li>
        <li>Fill out the form with the condition details.</li>
        <li>View existing conditions by clicking on markers.</li>
        
      </ul>
    </div>
  );
};

export default SideBar;
