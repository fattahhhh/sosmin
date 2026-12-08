import { cn } from "@/lib/utils";
import type { RoomStatus, RoundStatus, TeamRoundStatus } from "@/lib/types";

const ROOM: Record<RoomStatus, { label: string; className: string }> = {
  waiting: {
    label: "Menunggu",
    className: "border-line-strong bg-surface text-ink-600",
  },
  active: {
    label: "Berjalan",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  paused: {
    label: "Dijeda",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  },
  finished: {
    label: "Selesai",
    className: "border-line bg-surface text-ink-500",
  },
};

const ROUND: Record<RoundStatus, { label: string; className: string }> = {
  selecting: {
    label: "Pilih level",
    className: "border-sky-200 bg-sky-50 text-sky-700",
  },
  answering: {
    label: "Mengerjakan",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  review: {
    label: "Pembahasan",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  },
  finished: {
    label: "Ronde selesai",
    className: "border-line bg-surface text-ink-500",
  },
};

const TEAM_ROUND: Record<TeamRoundStatus, { label: string; className: string }> = {
  selecting: {
    label: "Memilih",
    className: "border-sky-200 bg-sky-50 text-sky-700",
  },
  answering: {
    label: "Mengerjakan",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  submitted: {
    label: "Terkirim",
    className: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  timeout: {
    label: "Waktu habis",
    className: "border-rose-200 bg-rose-50 text-rose-700",
  },
  skipped: {
    label: "Dilewati",
    className: "border-line bg-surface text-ink-500",
  },
};

export function RoomStatusPill({ status }: { status: RoomStatus }) {
  const item = ROOM[status];
  return (
    <span className={cn("badge", item.className)}>
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "active" && "animate-pulse bg-emerald-500",
          status === "paused" && "bg-amber-500",
          status === "waiting" && "bg-ink-400",
          status === "finished" && "bg-ink-400",
        )}
      />
      {item.label}
    </span>
  );
}

export function RoundStatusPill({ status }: { status: RoundStatus }) {
  const item = ROUND[status];
  return <span className={cn("badge", item.className)}>{item.label}</span>;
}

export function TeamRoundPill({
  status,
  waiting = false,
}: {
  status: TeamRoundStatus;
  waiting?: boolean;
}) {
  if (waiting && status === "selecting") {
    return (
      <span className="badge border-line-strong bg-surface text-ink-600">
        Menunggu giliran
      </span>
    );
  }
  const item = TEAM_ROUND[status];
  return <span className={cn("badge", item.className)}>{item.label}</span>;
}
