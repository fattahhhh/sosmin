"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { readError } from "@/lib/errors";

export type RoomActionState = {
  error?: string;
  success?: string;
  roomId?: string;
} | null;

export async function createRoomAction(
  _prev: RoomActionState,
  formData: FormData,
): Promise<RoomActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const maxTeams = Number(formData.get("max_teams") ?? 8);
  const duration = Number(formData.get("duration") ?? 300);
  const questionsPerRound = Number(formData.get("questions_per_round") ?? 1);

  if (name.length < 3) {
    return { error: "Nama room minimal 3 karakter." };
  }
  if (!Number.isFinite(maxTeams) || maxTeams < 2 || maxTeams > 20) {
    return { error: "Jumlah tim harus 2–20." };
  }
  if (!Number.isFinite(duration) || duration < 10 || duration > 10800) {
    return { error: "Durasi harus 10–10800 detik." };
  }
  if (!Number.isFinite(questionsPerRound) || questionsPerRound < 1 || questionsPerRound > 20) {
    return { error: "Jumlah soal per ronde harus 1–20." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_room", {
    p_name: name,
    p_max_teams: maxTeams,
    p_duration: duration,
    p_questions_per_round: questionsPerRound,
  });

  if (error) return { error: readError(error) };

  revalidatePath("/moderator/dashboard");
  const result = data as { room_id: string; room_code: string };
  return {
    success: `Room ${result.room_code} berhasil dibuat.`,
    roomId: result.room_id,
  };
}

export async function updateRoomAction(
  _prev: RoomActionState,
  formData: FormData,
): Promise<RoomActionState> {
  const roomId = String(formData.get("room_id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const maxTeams = Number(formData.get("max_teams") ?? 8);
  const duration = Number(formData.get("duration") ?? 300);
  const questionsPerRound = Number(formData.get("questions_per_round") ?? 1);

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_room", {
    p_room_id: roomId,
    p_name: name,
    p_max_teams: maxTeams,
    p_duration: duration,
    p_questions_per_round: questionsPerRound,
  });

  if (error) return { error: readError(error) };

  revalidatePath(`/moderator/room/${roomId}`);
  return { success: "Pengaturan room diperbarui." };
}

async function assertSuperAdmin(supabase: Awaited<ReturnType<typeof createClient>>) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return "Sesi tidak ditemukan. Muat ulang halaman lalu coba lagi.";

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_active || profile.role !== "super_admin") {
    return "Hanya Super Admin yang dapat menghapus room.";
  }

  return null;
}

export async function deleteRoomAction(
  _prev: RoomActionState,
  formData: FormData,
): Promise<RoomActionState> {
  const mode = String(formData.get("mode") ?? "single");
  const roomId = String(formData.get("room_id") ?? "").trim();

  const supabase = await createClient();

  const denied = await assertSuperAdmin(supabase);
  if (denied) return { error: denied };

  if (mode === "finished") {
    const { data, error } = await supabase.rpc("delete_finished_rooms");
    if (error) return { error: readError(error) };

    const result = data as { deleted?: number } | null;
    const deleted = result?.deleted ?? 0;

    revalidatePath("/admin/rooms");
    revalidatePath("/moderator/dashboard");

    if (deleted === 0) {
      return { success: "Tidak ada room selesai yang perlu dihapus." };
    }
    return { success: `${deleted} room selesai dihapus permanen.` };
  }

  if (!roomId) return { error: "Room tidak valid." };

  const { data, error } = await supabase.rpc("delete_room", {
    p_room_id: roomId,
  });

  if (error) return { error: readError(error) };

  revalidatePath("/admin/rooms");
  revalidatePath("/moderator/dashboard");
  revalidatePath(`/moderator/room/${roomId}`);

  const result = data as { room_code?: string } | null;
  return {
    success: result?.room_code
      ? `Room ${result.room_code} dihapus permanen.`
      : "Room dihapus permanen.",
  };
}
