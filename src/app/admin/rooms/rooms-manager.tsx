"use client";

import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  AlertCircle,
  CheckCircle2,
  DoorOpen,
  Layers,
  Loader2,
  Search,
  Timer,
  Trash2,
  Users,
} from "lucide-react";
import { deleteRoomAction, type RoomActionState } from "@/actions/rooms";
import { RoomStatusPill } from "@/components/status-pill";
import { cn, formatDateTime } from "@/lib/utils";
import type { RoomStatus } from "@/lib/types";

export type RoomRow = {
  id: string;
  room_code: string;
  room_name: string;
  status: RoomStatus;
  max_teams: number;
  question_duration_seconds: number;
  current_round_number: number;
  created_at: string;
  finished_at: string | null;
  host: { full_name: string } | { full_name: string }[] | null;
  teams: { count: number }[] | null;
  participants: { count: number }[] | null;
};

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "finished", label: "Selesai" },
  { key: "active", label: "Berjalan" },
  { key: "waiting", label: "Menunggu" },
];

type FilterKey = "all" | "finished" | "active" | "waiting";

function hostName(room: RoomRow) {
  const host = room.host;
  if (!host) return "Tanpa host";
  return Array.isArray(host) ? (host[0]?.full_name ?? "Tanpa host") : host.full_name;
}

export function RoomsManager({ rooms }: { rooms: RoomRow[] }) {
  const [state, formAction] = useActionState<RoomActionState, FormData>(
    deleteRoomAction,
    null,
  );
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");

  const counts = useMemo<Record<FilterKey, number>>(
    () => ({
      all: rooms.length,
      finished: rooms.filter((room) => room.status === "finished").length,
      active: rooms.filter(
        (room) => room.status === "active" || room.status === "paused",
      ).length,
      waiting: rooms.filter((room) => room.status === "waiting").length,
    }),
    [rooms],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rooms.filter((room) => {
      const matchStatus =
        filter === "all"
          ? true
          : filter === "active"
            ? room.status === "active" || room.status === "paused"
            : room.status === filter;
      if (!matchStatus) return false;
      if (!needle) return true;
      return (
        room.room_name.toLowerCase().includes(needle) ||
        room.room_code.toLowerCase().includes(needle) ||
        hostName(room).toLowerCase().includes(needle)
      );
    });
  }, [rooms, query, filter]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Super Admin</p>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-ink-950">
            Kelola room
          </h1>
          <p className="mt-1 max-w-xl text-sm text-ink-500">
            Hapus room yang sudah tidak dipakai. Peserta, tim, ronde, jawaban, dan skor di
            dalamnya ikut terhapus permanen.
          </p>
        </div>

        <form
          action={formAction}
          onSubmit={(event) => {
            if (counts.finished === 0) {
              event.preventDefault();
              return;
            }
            if (
              !window.confirm(
                `Hapus ${counts.finished} room berstatus selesai? Semua data di dalamnya akan terhapus permanen dan tidak bisa dikembalikan.`,
              )
            ) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="mode" value="finished" />
          <SubmitButton
            label={`Hapus ${counts.finished} room selesai`}
            pendingLabel="Menghapus…"
            disabled={counts.finished === 0}
          />
        </form>
      </div>

      {state?.error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}
      {state?.success && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{state.success}</span>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama room, kode, atau host…"
            className="input pl-9"
            maxLength={80}
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-bold transition",
                filter === item.key
                  ? "border-brand-200 bg-brand-50 text-brand-600"
                  : "border-line bg-white text-ink-500 hover:border-line-strong hover:text-ink-900",
              )}
            >
              {item.label}
              <span className="ml-1.5 font-mono text-[11px] text-ink-400">
                {counts[item.key]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {rooms.length === 0 ? (
        <div className="card grid place-items-center p-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-500">
            <DoorOpen className="h-6 w-6" />
          </span>
          <p className="mt-4 font-bold text-ink-950">Belum ada room</p>
          <p className="mt-1 text-sm text-ink-500">
            Room yang dibuat moderator akan muncul di sini.
          </p>
        </div>
      ) : visible.length === 0 ? (
        <div className="card grid place-items-center p-12 text-center">
          <p className="font-semibold text-ink-950">Tidak ada room yang cocok</p>
          <p className="mt-1 text-sm text-ink-500">
            Ubah kata kunci atau pilih filter lain.
          </p>
        </div>
      ) : (
        <ul className="grid gap-2.5">
          {visible.map((room) => {
            const teamCount = room.teams?.[0]?.count ?? 0;
            const participantCount = room.participants?.[0]?.count ?? 0;
            const locked = room.status === "active" || room.status === "paused";

            return (
              <li
                key={room.id}
                className="card flex flex-wrap items-center justify-between gap-4 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <RoomStatusPill status={room.status} />
                    <span className="badge border-line-strong bg-surface font-mono text-ink-600">
                      {room.room_code}
                    </span>
                    <span className="text-[11px] font-medium text-ink-400">
                      Ronde {room.current_round_number}
                    </span>
                  </div>
                  <h3 className="mt-2 truncate text-base font-extrabold tracking-tight text-ink-950">
                    {room.room_name}
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-400">
                    Host {hostName(room)} · dibuat {formatDateTime(room.created_at)}
                    {room.finished_at
                      ? ` · selesai ${formatDateTime(room.finished_at)}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-ink-600">
                  <span className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5">
                    <Users className="h-3.5 w-3.5 text-brand-500" />
                    {teamCount}/{room.max_teams} tim
                  </span>
                  <span className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5">
                    <Layers className="h-3.5 w-3.5 text-sky-600" />
                    {participantCount} peserta
                  </span>
                  <span className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5">
                    <Timer className="h-3.5 w-3.5 text-brand-500" />
                    {room.question_duration_seconds}s
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {locked && (
                    <span className="hidden text-[11px] font-medium text-ink-400 sm:inline">
                      Selesaikan dulu
                    </span>
                  )}
                  <form
                    action={formAction}
                    onSubmit={(event) => {
                      if (
                        !window.confirm(
                          `Hapus room "${room.room_name}" (${room.room_code})? Semua peserta, tim, jawaban, dan skor di room ini akan terhapus permanen.`,
                        )
                      ) {
                        event.preventDefault();
                      }
                    }}
                  >
                    <input type="hidden" name="mode" value="single" />
                    <input type="hidden" name="room_id" value={room.id} />
                    <SubmitButton
                      label="Hapus"
                      pendingLabel="Menghapus…"
                      disabled={locked}
                      compact
                    />
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SubmitButton({
  label,
  pendingLabel,
  disabled,
  compact,
}: {
  label: string;
  pendingLabel: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      className={cn("btn-danger", compact && "btn-sm")}
      disabled={pending || disabled}
      title={
        disabled && !pending ? "Room sedang berjalan. Selesaikan room terlebih dahulu." : undefined
      }
    >
      {pending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Trash2 className="h-3.5 w-3.5" />
      )}
      {pending ? pendingLabel : label}
    </button>
  );
}
