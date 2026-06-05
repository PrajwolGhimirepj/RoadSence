import React, { useState, useEffect } from "react";

const popupBase = {
  position: "absolute",
  background: "#fff",
  padding: "8px",
  borderRadius: "6px",
  boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
  zIndex: 1000,
  minWidth: 200,
};

const inputStyle = {
  width: "100%",
  padding: "6px 8px",
  marginBottom: "6px",
  boxSizing: "border-box",
};

const ConditionForm = ({
  location,
  position,
  onSave,
  onCancel,
  initialData,
}) => {
  const [name, setName] = useState(initialData?.name || "");
  const [condition, setCondition] = useState(initialData?.condition || "");

  useEffect(() => {
    setName(initialData?.name || "");
    setCondition(initialData?.condition || "");
  }, [location, initialData]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({ name, condition, latitude: location[0], longitude: location[1] });
  };

  const left = (position?.x || 0) + 8;
  const top = (position?.y || 0) + 8;

  return (
    <form
      onSubmit={handleSubmit}
      style={{ ...popupBase, left: left + "px", top: top + "px" }}
    >
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Condition Info</div>
      <input
        style={inputStyle}
        placeholder="Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        style={inputStyle}
        placeholder="Road condition"
        value={condition}
        onChange={(e) => setCondition(e.target.value)}
      />
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
        <button type="button" onClick={onCancel} style={{ padding: "6px 8px" }}>
          Cancel
        </button>
        <button type="submit" style={{ padding: "6px 8px" }}>
          Save
        </button>
      </div>
    </form>
  );
};

export default ConditionForm;
