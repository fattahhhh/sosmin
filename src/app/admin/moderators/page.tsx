import type { Metadata } from "next";
import { StaffNav } from "@/components/staff-nav";
import { SetupNotice } from "@/components/setup-notice";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ModeratorsManager } from "./moderators-manager";

export const metadata: Metadata = { title: "Staf" };
export const dynamic = "force-dynamic";

export default async function ModeratorsPage() {
  const { profile, user } = await requireSuperAdmin();

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
        <StaffNav name={profile.full_name} role={profile.role} active="moderators" />
        <SetupNotice message="SUPABASE_SERVICE_ROLE_KEY belum diatur di .env.local. Pembuatan akun staf membutuhkan service role." />
      </main>
    );
  }

  const [{ data: profiles }, { data: usersData }] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, role, is_active, created_at")
      .order("created_at"),
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
  ]);

  const emailById = new Map(
    (usersData?.users ?? []).map((item) => [item.id, item.email ?? "—"]),
  );

  const rows = (profiles ?? []).map((item) => ({
    ...item,
    email: emailById.get(item.id) ?? "—",
  }));

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
      <StaffNav name={profile.full_name} role={profile.role} active="moderators" />
      <ModeratorsManager rows={rows as never} currentUserId={user.id} />
    </main>
  );
}
