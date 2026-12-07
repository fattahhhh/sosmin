import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffNav } from "@/components/staff-nav";
import { createClient } from "@/lib/supabase/server";
import type { RoomState } from "@/lib/types";
import { RoomConsole } from "./room-console";

export const metadata: Metadata = { title: "Kontrol Room" };
export const dynamic = "force-dynamic";

export default async function ModeratorRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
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

  const { data: room } = await supabase
    .from("rooms")
    .select("id, room_code, room_name")
    .eq("id", id)
    .maybeSingle();

  if (!room) redirect("/moderator/dashboard");

  const { data: initial } = await supabase.rpc("get_room_state", {
    p_room_code: room.room_code,
  });

  if (!initial) redirect("/moderator/dashboard");

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
      <StaffNav name={profile.full_name} role={profile.role} active="dashboard" />
      <RoomConsole
        initial={initial as RoomState}
        staffName={profile.full_name}
      />
    </main>
  );
}
