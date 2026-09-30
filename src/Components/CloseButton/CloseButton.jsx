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
    >
      {/* <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
        <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg> */}
    </button>
  );
}
