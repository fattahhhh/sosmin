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

export async function saveCategoryAction(
  _prev: ManageState,
  formData: FormData,
): Promise<ManageState> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    return { error: readError(error) };
  }

  const id = String(formData.get("category_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;

  if (name.length < 2) return { error: "Nama kategori minimal 2 karakter." };

  const admin = createAdminClient();
  if (id) {
    const { error } = await admin
      .from("categories")
      .update({ name, description })
      .eq("id", id);
    if (error) return { error: readError(error) };
  } else {
    const { error } = await admin
      .from("categories")
      .insert({ name, description });
    if (error) return { error: readError(error) };
  }

  revalidatePath("/admin/categories");
  revalidatePath("/admin/questions");
  return { success: id ? "Kategori diperbarui." : "Kategori ditambahkan." };
}

export async function toggleCategoryAction(formData: FormData) {
  try {
    await requireSuperAdmin();
  } catch {
    return;
  }
  const id = String(formData.get("category_id") ?? "");
  const next = String(formData.get("is_active") ?? "false") === "true";
  if (!id) return;
  const admin = createAdminClient();
  await admin.from("categories").update({ is_active: next }).eq("id", id);
  revalidatePath("/admin/categories");
}

export async function deleteCategoryAction(formData: FormData) {
  try {
    await requireSuperAdmin();
  } catch {
    return;
  }
  const id = String(formData.get("category_id") ?? "");
  if (!id) return;
  const admin = createAdminClient();
  const { error } = await admin.from("categories").delete().eq("id", id);
  if (!error) {
    revalidatePath("/admin/categories");
  }
}
