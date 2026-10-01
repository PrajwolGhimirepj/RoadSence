import "./CloseButton.css";

export default function CloseButton({ onClick, label = "Close popup" }) {
  return (
    <button
      type="button"
      className="popup-close-button"
      aria-label={label}
      title={label}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.(event);
      }}
    ></button>
  );
}
