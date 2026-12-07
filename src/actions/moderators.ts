"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readError } from "@/lib/errors";
import type { ManageState } from "./questions";

async function requireSuperAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("AUTH_REQUIRED");
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile?.is_active || profile.role !== "super_admin") {
    throw new Error("FORBIDDEN");
  }
  return user;
}

export async function createModeratorAction(
  _prev: ManageState,
  formData: FormData,
): Promise<ManageState> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    return { error: readError(error) };
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const name = String(formData.get("full_name") ?? "").trim();
  const role = String(formData.get("role") ?? "moderator");

  if (!email.includes("@")) return { error: "Email tidak valid." };
  if (password.length < 8) return { error: "Password minimal 8 karakter." };
  if (name.length < 2) return { error: "Nama minimal 2 karakter." };
  if (!["moderator", "super_admin"].includes(role)) {
    return { error: "Peran tidak valid." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });

  if (error || !data.user) {
    if (error?.message.toLowerCase().includes("already")) {
      return { error: "Email sudah terdaftar." };
    }
    return { error: readError(error) };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: data.user.id,
    full_name: name,
    role,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: readError(profileError) };
  }

  revalidatePath("/admin/moderators");
  return { success: `Akun ${email} berhasil dibuat.` };
}

export async function deleteModeratorAction(
  _prev: ManageState,
  formData: FormData,
): Promise<ManageState> {
  let currentUser: Awaited<ReturnType<typeof requireSuperAdmin>>;
  try {
    currentUser = await requireSuperAdmin();
  } catch (error) {
    return { error: readError(error) };
  }

  const id = String(formData.get("profile_id") ?? "").trim();
  if (!id) return { error: "ID staf tidak valid." };
  if (currentUser.id === id) {
    return { error: "Anda tidak dapat menghapus akun Anda sendiri." };
  }

  const admin = createAdminClient();

  const { count: roomCount, error: roomCheckError } = await admin
    .from("rooms")
    .select("id", { count: "exact", head: true })
    .eq("host_id", id);

  if (roomCheckError) {
    return { error: readError(roomCheckError) };
  }

  if ((roomCount ?? 0) > 0) {
    return {
      error: `Akun tidak dapat dihapus karena masih menjadi host di ${roomCount} room. Hapus room miliknya terlebih dahulu di Kelola room.`,
    };
  }

  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) {
    return { error: readError(error) };
  }

  revalidatePath("/admin/moderators");
  return { success: "Akun staf berhasil dihapus." };
}

export async function updateModeratorRoleAction(formData: FormData) {
  try {
    await requireSuperAdmin();
  } catch {
    return;
  }
  const id = String(formData.get("profile_id") ?? "");
  const role = String(formData.get("role") ?? "moderator");
  if (!id || !["moderator", "super_admin"].includes(role)) return;
  const admin = createAdminClient();
  await admin.from("profiles").update({ role }).eq("id", id);
  revalidatePath("/admin/moderators");
}
