import { Medal, Trophy } from "lucide-react";
import type { LeaderboardRow } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

export function Leaderboard({
  rows,
  highlightTeamId,
  compact = false,
}: {
  rows: LeaderboardRow[];
  highlightTeamId?: string | null;
  compact?: boolean;
}) {
  if (!rows.length) {
    return (
      <p className="rounded-xl border border-dashed border-line-strong bg-surface px-4 py-6 text-center text-sm text-ink-400">
        Leaderboard muncul setelah tim memiliki skor.
      </p>
    );
  }

  return (
    <ol className="space-y-2">
      {rows.map((row, index) => {
        const isMe = row.team_id === highlightTeamId;
        return (
          <li
            key={row.team_id}
            className={cn(
              "flex items-center gap-3 rounded-xl border px-3 transition",
              compact ? "py-2" : "py-2.5",
              isMe
                ? "border-brand-200 bg-brand-50"
                : "border-line bg-white hover:border-line-strong",
            )}
          >
            <span
              className={cn(
                "grid shrink-0 place-items-center rounded-lg text-xs font-extrabold",
                compact ? "h-6 w-6" : "h-7 w-7",
                index === 0
                  ? "bg-brand-500 text-white"
                  : index === 1
                    ? "bg-ink-800 text-white"
                    : index === 2
                      ? "bg-amber-600 text-white"
                      : "bg-surface-2 text-ink-500",
              )}
            >
              {index === 0 ? <Trophy className="h-3.5 w-3.5" /> : index + 1}
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-ink-950">
                {row.team_name}
                {isMe && (
                  <span className="ml-2 text-[10px] font-extrabold uppercase tracking-wider text-brand-500">
                    tim kamu
                  </span>
                )}
              </span>
              {!compact && (
                <span className="block text-[11px] text-ink-400">
                  {row.is_final ? "Final" : "Sementara"} · maks{" "}
                  {formatNumber(row.max_points)}
                </span>
              )}
            </span>

            <span className="text-right">
              <span className="block font-mono text-sm font-extrabold text-brand-600">
                {formatNumber(row.total_points)}
              </span>
              {!compact && (
                <span className="block text-[10px] uppercase tracking-wide text-ink-400">
                  poin
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function Podium({ rows }: { rows: LeaderboardRow[] }) {
  const top = rows.slice(0, 3);
  if (!top.length) return null;

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {top.map((row, index) => (
        <div
          key={row.team_id}
          className={cn(
            "card p-4 text-center",
            index === 0 && "border-brand-200 bg-brand-50",
          )}
        >
          <Medal
            className={cn(
              "mx-auto h-6 w-6",
              index === 0
                ? "text-brand-500"
                : index === 1
                  ? "text-ink-500"
                  : "text-amber-600",
            )}
          />
          <p className="mt-2 truncate font-bold text-ink-950">{row.team_name}</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-brand-600">
            {formatNumber(row.total_points)}
          </p>
          <p className="text-[10px] uppercase tracking-wider text-ink-400">poin</p>
        </div>
      ))}
    </div>
  );
}
