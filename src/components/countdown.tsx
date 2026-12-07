"use client";

import { useEffect, useMemo, useState } from "react";
import { Pause, Timer } from "lucide-react";
import { cn } from "@/lib/utils";

export function Countdown({
  endsAt,
  serverTime,
  paused,
  className,
  compact = false,
}: {
  endsAt: string | null;
  serverTime: string | null;
  paused?: boolean;
  className?: string;
  compact?: boolean;
}) {
  const offset = useMemo(() => {
    if (!serverTime) return 0;
    return new Date(serverTime).getTime() - Date.now();
  }, [serverTime]);

  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  if (paused) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 font-mono font-extrabold text-amber-600",
          className,
        )}
      >
        <Pause className="h-3.5 w-3.5" /> DIJEDA
      </span>
    );
  }

  if (!endsAt) {
    return (
      <span className={cn("font-mono text-ink-400", className)}>
        <Timer className="mr-1 inline h-3.5 w-3.5" /> --
      </span>
    );
  }

  const left = Math.max(
    0,
    Math.ceil((new Date(endsAt).getTime() - (now + offset)) / 1000),
  );
  const minutes = Math.floor(left / 60);
  const seconds = left % 60;
  const urgent = left <= 10;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono font-extrabold tabular-nums",
        urgent ? "text-rose-600" : "text-brand-600",
        compact ? "text-sm" : "text-xl",
        className,
      )}
    >
      <Timer className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
    </span>
  );
}
