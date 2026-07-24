import React from "react";
import "./Report.css";
import Card from "../Card/Card";

const reports = [
  {
    id: 1,
    title: "Road Blocked",
    location: "New Baneshwor",
    description:
      "The road is under construction and has no path to ride through. Pedestrians may be able to walk across. Avoid the road if possible.",
    date: "Monday 06/07",
    category: "Community Post",
    image: "/images/road-blocked-1.jpg",
  },
  {
    id: 2,
    title: "Large Pothole",
    location: "Koteshwor",
    description:
      "A large pothole has formed in the middle of the road. Two-wheelers should proceed carefully, especially during rain.",
    date: "Tuesday 06/08",
    category: "Road Hazard",
    image: "/images/pothole-1.jpg",
  },
  {
    id: 3,
    title: "Flooded Street",
    location: "Kalanki",
    description:
      "Heavy rainfall has caused waterlogging on the main road. Traffic is moving slowly and some lanes are inaccessible.",
    date: "Wednesday 06/09",
    category: "Weather Alert",
    image: "/images/flooded-road-1.jpg",
  },
  {
    id: 4,
    title: "Accident Reported",
    location: "Maitighar",
    description:
      "A minor vehicle collision has been reported. Expect temporary congestion while authorities clear the scene.",
    date: "Thursday 06/10",
    category: "Traffic Incident",
    image: "/images/accident-1.jpg",
  },
  {
    id: 5,
    title: "Road Reopened",
    location: "Thamel",
    description:
      "Construction work has been completed and the road is now fully open for all vehicles and pedestrians.",
    date: "Friday 06/11",
    category: "Community Update",
    image: "/images/road-open-1.jpg",
  },
];

const Report = () => {
  return (
    <div className="report-container">
      {reports.map((report) => (
        <Card
          key={report.id}
          title={report.title}
          location={report.location}
          description={report.description}
          imageUrl={report.image}
          badge={report.category}
          badgeVariant="community"
        />
      ))}
    </div>
  );
};

export default Report;