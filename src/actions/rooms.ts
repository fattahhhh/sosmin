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
  const duration = Number(formData.get("duration") ?? 60);

  if (name.length < 3) {
    return { error: "Nama room minimal 3 karakter." };
  }
  if (!Number.isFinite(maxTeams) || maxTeams < 2 || maxTeams > 20) {
    return { error: "Jumlah tim harus 2–20." };
  }
  if (!Number.isFinite(duration) || duration < 10 || duration > 3600) {
    return { error: "Durasi harus 10–3600 detik." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_room", {
    p_name: name,
    p_max_teams: maxTeams,
    p_duration: duration,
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
  const duration = Number(formData.get("duration") ?? 60);

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_room", {
    p_room_id: roomId,
    p_name: name,
    p_max_teams: maxTeams,
    p_duration: duration,
  });

  if (error) return { error: readError(error) };

  revalidatePath(`/moderator/room/${roomId}`);
  return { success: "Pengaturan room diperbarui." };
}
