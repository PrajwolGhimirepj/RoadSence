import React from "react";
import "./Card.css";

const Card = ({
  title = "Road Blocked",
  location = "New Baneshwor",
  description = "The road is under construction and has no path to ride through. Pedestrians maybe able to walk across. Avoid the road if possible.",
  imageUrl = null,
  badge = "Community Post",
  badgeVariant = "community",
}) => {
  return (
    <div className="road-card">
      <div className="road-card__image-wrap">
        {imageUrl ? (
          <img src={imageUrl}  className="road-card__image" />
        ) : (
          <div className="road-card__image-placeholder">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
          </div>
        )}
      </div>

      <div className="road-card__body">
        <div className="road-card__content">
          <h3 className="road-card__title">{title}</h3>
          <p className="road-card__location">{location}</p>
          <p className="road-card__description">{description}</p>
        </div>

        <div className="road-card__footer">
          <span className={`road-card__badge road-card__badge--${badgeVariant}`}>
            {badge}
          </span>
        </div>
      </div>
    </div>
  );
};

export default Card;
