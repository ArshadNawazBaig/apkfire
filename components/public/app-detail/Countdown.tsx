"use client";
import { useEffect, useState } from "react";

export function Countdown({
  seconds,
  onDone,
  ring,
  redirect = false,
}: {
  seconds: number;
  onDone: () => void;
  ring: boolean;
  redirect?: boolean;
}) {
  const [remaining, setRemaining] = useState(seconds);
  useEffect(() => {
    const finish = Date.now() + seconds * 1000;
    const tick = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((finish - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        window.clearInterval(tick);
        onDone();
      }
    }, 200);
    return () => window.clearInterval(tick);
  }, [seconds, onDone]);
  return (
    <span className={"appfire-countdown" + (ring ? " ring" : "")} role="status">
      {redirect ? "Opening link in" : "Available in"} {remaining}s
    </span>
  );
}
