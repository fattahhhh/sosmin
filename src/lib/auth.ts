import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

export type StaffProfile = {
  id: string;
  full_name: string;
  role: "super_admin" | "moderator";
  is_active: boolean;
};

export async function requireStaff() {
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

  return { supabase, user, profile: profile as StaffProfile };
}

export async function requireSuperAdmin() {
  const context = await requireStaff();
  if (context.profile.role !== "super_admin") {
    redirect("/moderator/dashboard");
  }
  return context;
}
