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

type OptionRow = {
  option_label: string;
  option_text: string;
  sort_order: number;
};

type QuestionInput = {
  categoryId: string;
  text: string;
  type: QuestionType;
  level: number;
  basePoints: number;
  options: OptionRow[];
  correctLabel: string;
  tfCorrect: boolean;
  sampleAnswer: string;
  expectedKeywords: string[];
  rawRubric: string;
  explanation: string | null;
  sourceReference: string | null;
  gradingNotes: string | null;
};

type ParsedQuestion = {
  category_id: string;
  question_text: string;
  question_type: QuestionType;
  difficulty_level: number;
  base_points: number;
  options: OptionRow[];
  answer_data: Record<string, unknown>;
  explanation: string | null;
  source_reference: string | null;
  rubric: unknown;
  grading_notes: string | null;
};

const OPTION_LABELS = ["A", "B", "C", "D", "E"] as const;
const MAX_BULK_QUESTIONS = 50;

function parseQuestionInput(
  input: QuestionInput,
): { error: string } | { parsed: ParsedQuestion } {
  if (!input.categoryId) return { error: "Pilih kategori terlebih dahulu." };
  if (input.text.length < 5) return { error: "Teks soal minimal 5 karakter." };
  if (input.text.length > 5000) return { error: "Teks soal maksimal 5000 karakter." };
  if (!["multiple_choice", "true_false", "essay", "case_study"].includes(input.type)) {
    return { error: "Tipe soal tidak valid." };
  }
  if (![1, 2, 3, 4].includes(input.level)) return { error: "Level harus 1–4." };
  if (!Number.isFinite(input.basePoints) || input.basePoints < 0 || input.basePoints > 10000) {
    return { error: "Poin dasar harus 0–10000." };
  }

  let answerData: Record<string, unknown>;

  if (input.type === "multiple_choice") {
    if (input.options.length < 2) {
      return { error: "Pilihan ganda membutuhkan minimal 2 opsi." };
    }
    const correct = input.correctLabel.trim().toUpperCase();
    if (!input.options.some((option) => option.option_label === correct)) {
      return { error: "Pilih label jawaban benar yang tersedia." };
    }
    answerData = { option_label: correct };
  } else if (input.type === "true_false") {
    answerData = { value: input.tfCorrect };
  } else {
    answerData = {
      sample_answer: input.sampleAnswer,
      expected_keywords: input.expectedKeywords,
    };
  }

  let rubric: unknown = null;
  if (input.rawRubric) {
    try {
      rubric = JSON.parse(input.rawRubric);
    } catch {
      return { error: "Rubrik bukan JSON yang valid." };
    }
  }

  return {
    parsed: {
      category_id: input.categoryId,
      question_text: input.text,
      question_type: input.type,
      difficulty_level: input.level,
      base_points: input.basePoints,
      options: input.type === "multiple_choice" ? input.options : [],
      answer_data: answerData,
      explanation: input.explanation,
      source_reference: input.sourceReference,
      rubric,
      grading_notes: input.gradingNotes,
    },
  };
}

export async function saveQuestionAction(
  _prev: ManageState,
  formData: FormData,
): Promise<ManageState> {
  try {
    let user: Awaited<ReturnType<typeof requireSuperAdmin>>;
    try {
      user = await requireSuperAdmin();
    } catch (error) {
      return { error: readError(error) };
    }

    const id = String(formData.get("question_id") ?? "").trim();
    const options = OPTION_LABELS.map((label, index) => ({
      option_label: label,
      option_text: String(formData.get(`option_${label}`) ?? "").trim(),
      sort_order: index + 1,
    })).filter((option) => option.option_text.length > 0);

    const validated = parseQuestionInput({
      categoryId: String(formData.get("category_id") ?? "").trim(),
      text: String(formData.get("question_text") ?? "").trim(),
      type: String(formData.get("question_type") ?? "") as QuestionType,
      level: Number(formData.get("difficulty_level")),
      basePoints: Number(formData.get("base_points")),
      options,
      correctLabel: String(formData.get("correct_label") ?? ""),
      tfCorrect: String(formData.get("tf_correct") ?? "true") === "true",
      sampleAnswer: String(formData.get("sample_answer") ?? "").trim(),
      expectedKeywords: String(formData.get("expected_keywords") ?? "")
        .split(",")
        .map((keyword) => keyword.trim())
        .filter(Boolean),
      rawRubric: String(formData.get("rubric_json") ?? "").trim(),
      explanation: String(formData.get("explanation") ?? "").trim() || null,
      sourceReference: String(formData.get("source_reference") ?? "").trim() || null,
      gradingNotes: String(formData.get("grading_notes") ?? "").trim() || null,
    });

    if ("error" in validated) return { error: validated.error };
    const { parsed } = validated;

    const admin = createAdminClient();
    let questionId = id;

    if (!questionId) {
      const { data, error } = await admin
        .from("questions")
        .insert({
          category_id: parsed.category_id,
          question_text: parsed.question_text,
          question_type: parsed.question_type,
          difficulty_level: parsed.difficulty_level,
          base_points: parsed.base_points,
          created_by: user.id,
        })
        .select("id")
        .single();

      if (error || !data) return { error: readError(error) };
      questionId = data.id;
    } else {
      const { error } = await admin
        .from("questions")
        .update({
          category_id: parsed.category_id,
          question_text: parsed.question_text,
          question_type: parsed.question_type,
          difficulty_level: parsed.difficulty_level,
          base_points: parsed.base_points,
        })
        .eq("id", questionId);
      if (error) return { error: readError(error) };

      await admin.from("question_options").delete().eq("question_id", questionId);
    }

    if (parsed.options.length > 0) {
      const { error } = await admin.from("question_options").insert(
        parsed.options.map((option) => ({ ...option, question_id: questionId })),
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
          answer_data: parsed.answer_data,
          explanation: parsed.explanation,
          source_reference: parsed.source_reference,
          rubric: parsed.rubric,
          grading_notes: parsed.grading_notes,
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

type BulkItemPayload = {
  category_id?: unknown;
  question_text?: unknown;
  question_type?: unknown;
  difficulty_level?: unknown;
  base_points?: unknown;
  options?: Record<string, unknown>;
  correct_label?: unknown;
  tf_correct?: unknown;
  sample_answer?: unknown;
  expected_keywords?: unknown;
  rubric_json?: unknown;
  explanation?: unknown;
  source_reference?: unknown;
};

export async function bulkCreateQuestionsAction(
  _prev: ManageState,
  formData: FormData,
): Promise<ManageState> {
  try {
    let user: Awaited<ReturnType<typeof requireSuperAdmin>>;
    try {
      user = await requireSuperAdmin();
    } catch (error) {
      return { error: readError(error) };
    }

    const rawItems = String(formData.get("items") ?? "");
    let items: BulkItemPayload[];
    try {
      const decoded = JSON.parse(rawItems);
      if (!Array.isArray(decoded)) {
        return { error: "Format daftar soal tidak valid." };
      }
      items = decoded as BulkItemPayload[];
    } catch {
      return { error: "Format daftar soal tidak valid." };
    }

    if (items.length === 0) {
      return { error: "Tambahkan minimal satu soal." };
    }
    if (items.length > MAX_BULK_QUESTIONS) {
      return { error: `Maksimal ${MAX_BULK_QUESTIONS} soal dalam sekali simpan.` };
    }

    const parsedItems: ParsedQuestion[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i] ?? {};
      const optionMap = item.options ?? {};
      const options = OPTION_LABELS.map((label, index) => ({
        option_label: label,
        option_text: String(optionMap[label] ?? "").trim(),
        sort_order: index + 1,
      })).filter((option) => option.option_text.length > 0);

      const validated = parseQuestionInput({
        categoryId: String(item.category_id ?? "").trim(),
        text: String(item.question_text ?? "").trim(),
        type: String(item.question_type ?? "") as QuestionType,
        level: Number(item.difficulty_level),
        basePoints: Number(item.base_points),
        options,
        correctLabel: String(item.correct_label ?? ""),
        tfCorrect: String(item.tf_correct ?? "true") === "true",
        sampleAnswer: String(item.sample_answer ?? "").trim(),
        expectedKeywords: String(item.expected_keywords ?? "")
          .split(",")
          .map((keyword) => keyword.trim())
          .filter(Boolean),
        rawRubric: String(item.rubric_json ?? "").trim(),
        explanation: String(item.explanation ?? "").trim() || null,
        sourceReference: String(item.source_reference ?? "").trim() || null,
        gradingNotes: null,
      });

      if ("error" in validated) {
        return { error: `Soal #${i + 1}: ${validated.error}` };
      }
      parsedItems.push(validated.parsed);
    }

    const admin = createAdminClient();
    const { data: insertedQuestions, error: insertError } = await admin
      .from("questions")
      .insert(
        parsedItems.map((item) => ({
          category_id: item.category_id,
          question_text: item.question_text,
          question_type: item.question_type,
          difficulty_level: item.difficulty_level,
          base_points: item.base_points,
          created_by: user.id,
        })),
      )
      .select("id");

    if (insertError || !insertedQuestions || insertedQuestions.length !== parsedItems.length) {
      return { error: readError(insertError) };
    }

    const createdIds = insertedQuestions.map((row) => row.id);
    const optionRows = parsedItems.flatMap((item, index) =>
      item.options.map((option) => ({
        ...option,
        question_id: createdIds[index],
      })),
    );

    if (optionRows.length > 0) {
      const { error: optionsError } = await admin
        .from("question_options")
        .insert(optionRows);

      if (optionsError) {
        await admin.from("questions").delete().in("id", createdIds);
        return { error: readError(optionsError) };
      }
    }

    const keyRows = parsedItems.map((item, index) => ({
      question_id: createdIds[index],
      answer_data: item.answer_data,
      explanation: item.explanation,
      source_reference: item.source_reference,
      rubric: item.rubric,
      grading_notes: item.grading_notes,
    }));

    const { error: keysError } = await admin
      .from("question_answer_keys")
      .insert(keyRows);

    if (keysError) {
      await admin.from("questions").delete().in("id", createdIds);
      return { error: readError(keysError) };
    }

    revalidatePath("/admin/questions");
    return {
      success:
        parsedItems.length === 1
          ? "1 soal baru berhasil ditambahkan."
          : `${parsedItems.length} soal baru berhasil ditambahkan.`,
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
