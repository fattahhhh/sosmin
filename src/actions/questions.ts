"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readError } from "@/lib/errors";
import type { QuestionType } from "@/lib/types";

export type ManageState = { error?: string; success?: string } | null;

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

export async function saveQuestionAction(
  _prev: ManageState,
  formData: FormData,
): Promise<ManageState> {
  try {
    try {
      await requireSuperAdmin();
    } catch (error) {
      return { error: readError(error) };
    }

    const id = String(formData.get("question_id") ?? "").trim();
    const categoryId = String(formData.get("category_id") ?? "").trim();
    const text = String(formData.get("question_text") ?? "").trim();
    const type = String(formData.get("question_type") ?? "") as QuestionType;
    const level = Number(formData.get("difficulty_level"));
    const basePoints = Number(formData.get("base_points"));

    if (!categoryId) return { error: "Pilih kategori terlebih dahulu." };
    if (text.length < 5) return { error: "Teks soal minimal 5 karakter." };
    if (!["multiple_choice", "true_false", "essay", "case_study"].includes(type)) {
      return { error: "Tipe soal tidak valid." };
    }
    if (![1, 2, 3, 4].includes(level)) return { error: "Level harus 1–4." };
    if (!Number.isFinite(basePoints) || basePoints < 0 || basePoints > 10000) {
      return { error: "Poin dasar harus 0–10000." };
    }

    const options = ["A", "B", "C", "D", "E"]
      .map((label, index) => ({
        option_label: label,
        option_text: String(formData.get(`option_${label}`) ?? "").trim(),
        sort_order: index + 1,
      }))
      .filter((option) => option.option_text.length > 0);

    let answerData: Record<string, unknown>;

    if (type === "multiple_choice") {
      if (options.length < 2) {
        return { error: "Pilihan ganda membutuhkan minimal 2 opsi." };
      }
      const correct = String(formData.get("correct_label") ?? "")
        .trim()
        .toUpperCase();
      if (!options.some((option) => option.option_label === correct)) {
        return { error: "Pilih label jawaban benar yang tersedia." };
      }
      answerData = { option_label: correct };
    } else if (type === "true_false") {
      const correct = String(formData.get("tf_correct") ?? "true");
      answerData = { value: correct === "true" };
    } else {
      const sample = String(formData.get("sample_answer") ?? "").trim();
      const keywords = String(formData.get("expected_keywords") ?? "")
        .split(",")
        .map((keyword) => keyword.trim())
        .filter(Boolean);
      answerData = { sample_answer: sample, expected_keywords: keywords };
    }

    let rubric: unknown = null;
    const rawRubric = String(formData.get("rubric_json") ?? "").trim();
    if (rawRubric) {
      try {
        rubric = JSON.parse(rawRubric);
      } catch {
        return { error: "Rubrik bukan JSON yang valid." };
      }
    }

    const explanation = String(formData.get("explanation") ?? "").trim() || null;
    const sourceReference =
      String(formData.get("source_reference") ?? "").trim() || null;
    const gradingNotes =
      String(formData.get("grading_notes") ?? "").trim() || null;

    const admin = createAdminClient();
    let questionId = id;

    if (!questionId) {
      const {
        data: { user },
      } = await (await createClient()).auth.getUser();

      const { data, error } = await admin
        .from("questions")
        .insert({
          category_id: categoryId,
          question_text: text,
          question_type: type,
          difficulty_level: level,
          base_points: basePoints,
          created_by: user?.id ?? null,
        })
        .select("id")
        .single();

      if (error || !data) return { error: readError(error) };
      questionId = data.id;
    } else {
      const { error } = await admin
        .from("questions")
        .update({
          category_id: categoryId,
          question_text: text,
          question_type: type,
          difficulty_level: level,
          base_points: basePoints,
        })
        .eq("id", questionId);
      if (error) return { error: readError(error) };

      await admin.from("question_options").delete().eq("question_id", questionId);
    }

    if (type === "multiple_choice" && options.length > 0) {
      const { error } = await admin.from("question_options").insert(
        options.map((option) => ({ ...option, question_id: questionId })),
      );
      if (error) {
        if (!id) await admin.from("questions").delete().eq("id", questionId);
        return { error: readError(error) };
      }
    }

    const { error: keyError } = await admin
      .from("question_answer_keys")
      .upsert(
        {
          question_id: questionId,
          answer_data: answerData,
          explanation,
          source_reference: sourceReference,
          rubric,
          grading_notes: gradingNotes,
        },
        { onConflict: "question_id" },
      );

    if (keyError) {
      if (!id) await admin.from("questions").delete().eq("id", questionId);
      return { error: readError(keyError) };
    }

    revalidatePath("/admin/questions");
    return {
      success: id ? "Soal diperbarui." : "Soal baru ditambahkan.",
    };
  } catch (error) {
    return { error: readError(error) };
  }
}

export async function toggleQuestionAction(formData: FormData) {
  try {
    await requireSuperAdmin();
  } catch {
    return;
  }
  const id = String(formData.get("question_id") ?? "");
  const next = String(formData.get("is_active") ?? "false") === "true";
  if (!id) return;
  const admin = createAdminClient();
  await admin.from("questions").update({ is_active: next }).eq("id", id);
  revalidatePath("/admin/questions");
}
