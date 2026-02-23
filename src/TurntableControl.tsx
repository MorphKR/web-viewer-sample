import React, { useState } from "react";
import AppStream from "./AppStream";

interface Props {
  enabled: boolean;
}
export default function TurntableControl({ enabled }: Props) {
  const [rotating, setRotating] = useState(false);
  const handleClick = () => {
    if (!enabled) return;
    const msg = {
      event_type: "rotate_request",
      payload: { mode: rotating ? "stop" : "continuous" },
    };
    AppStream.sendMessage(JSON.stringify(msg));
    setRotating(!rotating);
    console.log("sent ->", msg);
  };
  return (
    <button
      style={{ padding: 8, fontSize: 16 }}
      disabled={!enabled}
      onClick={handleClick}
    >
      {rotating ? "Stop" : "Start Rotation"}
    </button>
  );
}