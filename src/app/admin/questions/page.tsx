import type { Metadata } from "next";
import { StaffNav } from "@/components/staff-nav";
import { SetupNotice } from "@/components/setup-notice";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { QuestionListItem } from "@/lib/types";
import { QuestionsManager } from "./questions-manager";

export const metadata: Metadata = { title: "Bank Soal" };
export const dynamic = "force-dynamic";

export default async function QuestionsPage() {
  const { profile } = await requireSuperAdmin();

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
        <StaffNav name={profile.full_name} role={profile.role} active="questions" />
        <SetupNotice message="SUPABASE_SERVICE_ROLE_KEY belum diatur di .env.local. Operasi bank soal membutuhkan service role di sisi server." />
      </main>
    );
  }

  const [{ data: categories }, { data: questions }] = await Promise.all([
    admin.from("categories").select("id, name, is_active").order("name"),
    admin
      .from("questions")
      .select(
        `id, question_text, question_type, difficulty_level, base_points, is_active, category_id,
         categories(name),
         question_options(option_label, option_text, sort_order),
         question_answer_keys(answer_data, explanation, source_reference, rubric)`,
      )
      .order("created_at", { ascending: false }),
  ]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-5">
      <StaffNav name={profile.full_name} role={profile.role} active="questions" />
      <QuestionsManager
        questions={(questions ?? []) as unknown as QuestionListItem[]}
        categories={categories ?? []}
      />
    </main>
  );
}
