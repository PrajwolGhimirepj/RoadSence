import { useState } from "react";

const Test = () => {
  const [name, setName] = useState("");

  const handleUpdate = (e) => {
    setName(e.target.value);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });

      const responseText = await response.text();

      let data = {};

      if (responseText) {
        try {
          data = JSON.parse(responseText);
        } catch {
          data = {
            error: "Invalid server response",
          };
        }
      }

      if (!response.ok) {
        throw new Error(data.error || "Request failed");
      }

      console.log("Success:", data);
    } catch (err) {
      console.error(err);
      console.log("Something went wrong.");
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <p>{name}</p>

      <label>Name</label>

      <input
        type="text"
        name="name"
        value={name}
        onChange={handleUpdate}
      />

      <button type="submit">Submit</button>
    </form>
  );
};

export default Test;