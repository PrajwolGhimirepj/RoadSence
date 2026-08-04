import { useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { clearNotification } from "../Redux/slices/NotificationSlice";
import "./Notifications.css";

const Notifications = () => {
  const dispatch = useDispatch();
  const notification = useSelector((state) => state.Notification.notification);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    if (!notification || !notification.message) return;

    const resetTimer = window.setTimeout(() => {
      setIsLeaving(false);
    }, 0);

    const timer = window.setTimeout(() => {
      setIsLeaving(true);
      window.setTimeout(() => {
        dispatch(clearNotification());
      }, 220);
    }, 3000);

    return () => {
      clearTimeout(resetTimer);
      clearTimeout(timer);
    };
  }, [notification, dispatch]);

  if (!notification || !notification.message) return null;

  const type = notification.type || "info";

  const dismissNotification = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    window.setTimeout(() => {
      dispatch(clearNotification());
    }, 220);
  };

  return (
    <div className={`notification-banner ${isLeaving ? "is-leaving" : ""}`}>
      <div className={`notification-card notification-${type}`}>
        <span className="notification-text">{notification.message}</span>
        <button
          className="notification-close"
          type="button"
          onClick={dismissNotification}
        >
          ×
        </button>
      </div>
    </div>
  );
};

export default Notifications;
