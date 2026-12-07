import type { Metadata } from "next";
import { StaffNav } from "@/components/staff-nav";
import { requireSuperAdmin } from "@/lib/auth";
import { RoomsManager, type RoomRow } from "./rooms-manager";

export const metadata: Metadata = { title: "Room" };
export const dynamic = "force-dynamic";

export default async function AdminRoomsPage() {
  const { supabase, profile } = await requireSuperAdmin();

  const { data: rooms } = await supabase
    .from("rooms")
    .select(
      "id, room_code, room_name, status, max_teams, question_duration_seconds, current_round_number, created_at, finished_at, host:profiles(full_name), teams(count), participants(count)",
    )
    .order("created_at", { ascending: false });

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
      <StaffNav name={profile.full_name} role={profile.role} active="rooms" />
      <RoomsManager rooms={(rooms ?? []) as unknown as RoomRow[]} />
    </main>
  );
}
