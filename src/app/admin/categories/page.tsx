import type { Metadata } from "next";
import { StaffNav } from "@/components/staff-nav";
import { SetupNotice } from "@/components/setup-notice";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { CategoriesManager } from "./categories-manager";

export const metadata: Metadata = { title: "Kategori" };
export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const { profile } = await requireSuperAdmin();

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
        <StaffNav name={profile.full_name} role={profile.role} active="categories" />
        <SetupNotice message="SUPABASE_SERVICE_ROLE_KEY belum diatur di .env.local. Pengelolaan kategori membutuhkan service role." />
      </main>
    );
  }

  const { data: categories } = await admin
    .from("categories")
    .select("id, name, description, is_active, created_at, questions(count)")
    .order("name");

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
      <StaffNav name={profile.full_name} role={profile.role} active="categories" />
      <CategoriesManager categories={(categories ?? []) as never} />
    </main>
  );
}
