import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  Layers,
  Timer,
  Users,
} from "lucide-react";
import { StaffNav } from "@/components/staff-nav";
import { RoomStatusPill } from "@/components/status-pill";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { CreateRoomForm } from "./create-room-form";

export const metadata: Metadata = { title: "Dashboard Staf" };
export const dynamic = "force-dynamic";

type RoomRow = {
  id: string;
  room_code: string;
  room_name: string;
  status: "waiting" | "active" | "paused" | "finished";
  max_teams: number;
  question_duration_seconds: number;
  current_round_number: number;
  created_at: string;
  teams: { count: number }[] | null;
  participants: { count: number }[] | null;
};

export default async function ModeratorDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/moderator/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active) redirect("/moderator/login");

  const { data: rooms } = await supabase
    .from("rooms")
    .select(
      "id, room_code, room_name, status, max_teams, question_duration_seconds, current_round_number, created_at, teams(count), participants(count)",
    )
    .order("created_at", { ascending: false });

  const list = (rooms ?? []) as unknown as RoomRow[];
  const counts = {
    total: list.length,
    active: list.filter((room) => room.status === "active" || room.status === "paused").length,
    waiting: list.filter((room) => room.status === "waiting").length,
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
      <StaffNav name={profile.full_name} role={profile.role} active="dashboard" />

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Control center</p>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-ink-950">
            Dashboard moderator
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Buat room, atur tim, dan jalankan ronde dari satu tempat.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Total" value={counts.total} />
          <Stat label="Berjalan" value={counts.active} accent />
          <Stat label="Menunggu" value={counts.waiting} />
        </div>
      </div>

      <CreateRoomForm />

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title">Room Anda</h2>
          <span className="text-xs font-semibold text-ink-400">{list.length} room</span>
        </div>

        {list.length === 0 ? (
          <div className="card grid place-items-center p-14 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-500">
              <Layers className="h-6 w-6" />
            </span>
            <p className="mt-4 font-bold text-ink-950">Belum ada room</p>
            <p className="mt-1 text-sm text-ink-500">
              Buat room pertama, lalu bagikan kodenya ke peserta.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {list.map((room) => {
              const teamCount = room.teams?.[0]?.count ?? 0;
              const participantCount = room.participants?.[0]?.count ?? 0;
              return (
                <Link
                  key={room.id}
                  href={`/moderator/room/${room.id}`}
                  className="card group p-5 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[0_26px_48px_-34px_rgba(255,23,68,0.45)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <RoomStatusPill status={room.status} />
                        <span className="badge border-line-strong bg-surface font-mono text-ink-600">
                          {room.room_code}
                        </span>
                      </div>
                      <h3 className="mt-3 truncate text-lg font-extrabold tracking-tight text-ink-950">
                        {room.room_name}
                      </h3>
                      <p className="mt-1 text-xs text-ink-400">
                        Dibuat {formatDateTime(room.created_at)}
                      </p>
                    </div>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-white text-ink-400 transition group-hover:border-brand-200 group-hover:bg-brand-50 group-hover:text-brand-500">
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                    <span className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 font-semibold text-ink-600">
                      <Users className="h-3.5 w-3.5 text-brand-500" />
                      {teamCount}/{room.max_teams} tim
                    </span>
                    <span className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 font-semibold text-ink-600">
                      <Layers className="h-3.5 w-3.5 text-sky-600" />
                      {participantCount} peserta
                    </span>
                    <span className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 font-semibold text-ink-600">
                      <Timer className="h-3.5 w-3.5 text-brand-500" />
                      {room.question_duration_seconds}s
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-ink-400">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Ronde {room.current_round_number} · {teamCount} tim terdaftar
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className="min-w-[86px] rounded-xl border border-line bg-white px-3 py-2 text-center shadow-sm">
      <p
        className={
          "font-mono text-xl font-extrabold " + (accent && value > 0 ? "text-brand-500" : "text-ink-950")
        }
      >
        {value}
      </p>
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-400">{label}</p>
    </div>
  );
}
