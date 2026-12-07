"use client";

import { useActionState, useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  X,
} from "lucide-react";
import { saveQuestionAction, toggleQuestionAction, type ManageState } from "@/actions/questions";
import {
  LEVELS,
  TYPE_LABEL,
  type QuestionListItem,
  type QuestionType,
} from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

type Category = { id: string; name: string; is_active: boolean };
type KeyRecord = {
  answer_data: Record<string, unknown>;
  explanation: string | null;
  source_reference: string | null;
  rubric: unknown;
};

function normalizeKey(
  raw: QuestionListItem["question_answer_keys"],
): KeyRecord | null {
  if (!raw) return null;
  if (Array.isArray(raw)) return (raw[0] as KeyRecord | undefined) ?? null;
  return raw as KeyRecord;
}

export function QuestionsManager({
  questions,
  categories,
}: {
  questions: QuestionListItem[];
  categories: Category[];
}) {
  const [editing, setEditing] = useState<QuestionListItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("all");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");

  const filtered = useMemo(() => {
    return questions.filter((question) => {
      if (search && !question.question_text.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      if (level !== "all" && question.difficulty_level !== Number(level)) return false;
      if (type !== "all" && question.question_type !== type) return false;
      if (status === "active" && !question.is_active) return false;
      if (status === "inactive" && question.is_active) return false;
      return true;
    });
  }, [questions, search, level, type, status]);

  const stats = {
    total: questions.length,
    active: questions.filter((question) => question.is_active).length,
    perLevel: [1, 2, 3, 4].map(
      (value) => questions.filter((question) => question.difficulty_level === value).length,
    ),
  };

  const closeEditor = useCallback(() => {
    setEditing(null);
    setCreating(false);
  }, []);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-500">
            Super Admin
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink-950">
            Bank soal
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Kelola soal, opsi, kunci jawaban, dan rubrik penilaian.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setCreating(true);
          }}
          className="btn-primary"
        >
          <Plus className="h-4 w-4" /> Soal baru
        </button>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Total soal" value={String(stats.total)} />
        <Stat label="Aktif" value={String(stats.active)} />
        <Stat label="Level 1–2" value={`${stats.perLevel[0]} / ${stats.perLevel[1]}`} />
        <Stat label="Level 3–4" value={`${stats.perLevel[2]} / ${stats.perLevel[3]}`} />
      </div>

      <div className="space-y-3">
        <div className="card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari teks soal..."
                  className="input py-2 pl-9 text-sm"
                />
              </div>
              <select
                value={level}
                onChange={(event) => setLevel(event.target.value)}
                className="input w-auto py-2 text-xs"
              >
                <option value="all">Semua level</option>
                {LEVELS.map((item) => (
                  <option key={item.level} value={item.level}>
                    Level {item.level} · {item.name}
                  </option>
                ))}
              </select>
              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
                className="input w-auto py-2 text-xs"
              >
                <option value="all">Semua tipe</option>
                {Object.entries(TYPE_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="input w-auto py-2 text-xs"
              >
                <option value="all">Semua status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="card grid place-items-center p-12 text-center">
              <BookOpen className="h-8 w-8 text-ink-400" />
              <p className="mt-3 font-semibold text-ink-950">Tidak ada soal</p>
              <p className="mt-1 text-sm text-ink-500">
                Ubah filter atau tambahkan soal baru.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((question) => {
                const levelInfo = LEVELS.find(
                  (item) => item.level === question.difficulty_level,
                );
                return (
                  <div
                    key={question.id}
                    className={cn(
                      "card p-4 transition",
                      editing?.id === question.id && "border-brand-300",
                      !question.is_active && "opacity-60",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "badge border-line bg-gradient-to-r text-ink-950",
                          levelInfo?.accent,
                        )}
                      >
                        L{question.difficulty_level} · {levelInfo?.name}
                      </span>
                      <span className="badge border-line bg-surface text-ink-600">
                        {TYPE_LABEL[question.question_type]}
                      </span>
                      <span className="badge border-line bg-surface text-ink-500">
                        {question.categories?.name ?? "Tanpa kategori"}
                      </span>
                      <span className="text-xs font-semibold text-brand-500">
                        {formatNumber(question.base_points)} poin
                      </span>
                      {!question.is_active && (
                        <span className="badge border-rose-200 bg-rose-50 text-rose-600">
                          nonaktif
                        </span>
                      )}
                    </div>

                    <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-ink-800">
                      {question.question_text}
                    </p>

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCreating(false);
                          setEditing(question);
                        }}
                        className="btn-secondary btn-sm"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </button>
                      <form action={toggleQuestionAction}>
                        <input type="hidden" name="question_id" value={question.id} />
                        <input
                          type="hidden"
                          name="is_active"
                          value={String(!question.is_active)}
                        />
                        <button type="submit" className="btn-ghost btn-sm">
                          <Power className="h-3.5 w-3.5" />
                          {question.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </form>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
      </div>

      {(editing || creating) && (
        <QuestionEditor
          key={editing?.id ?? "new"}
          initial={editing ?? undefined}
          categories={categories}
          onClose={closeEditor}
        />
      )}
    </div>
  );
}

function QuestionEditor({
  initial,
  categories,
  onClose,
}: {
  initial?: QuestionListItem;
  categories: Category[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ManageState, FormData>(
    saveQuestionAction,
    null,
  );

  const key = normalizeKey(initial?.question_answer_keys ?? null);
  const answer = (key?.answer_data ?? {}) as Record<string, unknown>;
  const options = [...(initial?.question_options ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order,
  );
  const optionText = (label: string) =>
    options.find((option) => option.option_label === label)?.option_text ?? "";

  const [type, setType] = useState<QuestionType>(
    initial?.question_type ?? "multiple_choice",
  );
  const [level, setLevel] = useState(initial?.difficulty_level ?? 1);
  const [points, setPoints] = useState(
    initial?.base_points ?? LEVELS[0].points,
  );

  const keywords = Array.isArray(answer.expected_keywords)
    ? (answer.expected_keywords as string[]).join(", ")
    : "";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink-950/40 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="question-editor-title"
        className="card flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col overflow-hidden p-0 shadow-[0_36px_90px_-36px_rgba(23,23,23,0.55)] sm:max-h-[calc(100dvh-3rem)]"
      >
        <div className="flex shrink-0 items-start justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 id="question-editor-title" className="font-bold text-ink-950">
              {initial ? "Edit soal" : "Soal baru"}
            </h2>
          <p className="truncate text-xs text-ink-500">
            {initial ? initial.question_text.slice(0, 48) + "..." : "Isi detail dan kunci jawaban."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="btn-ghost btn-sm shrink-0"
          aria-label="Tutup editor"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <form action={action} className="flex min-h-0 flex-1 flex-col">
        <input type="hidden" name="question_id" value={initial?.id ?? ""} />

        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">

        <div>
          <label className="label">Kategori</label>
          <select
            name="category_id"
            defaultValue={initial?.category_id ?? categories[0]?.id ?? ""}
            className="input"
            required
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.is_active ? "" : " (arsip)"}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Teks soal</label>
          <textarea
            name="question_text"
            defaultValue={initial?.question_text ?? ""}
            rows={4}
            maxLength={5000}
            required
            minLength={5}
            className="input resize-y"
            placeholder="Tulis pertanyaan yang jelas dan tidak ambigu..."
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Tipe</label>
            <select
              name="question_type"
              value={type}
              onChange={(event) => setType(event.target.value as QuestionType)}
              className="input"
            >
              {Object.entries(TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Level</label>
            <select
              name="difficulty_level"
              value={level}
              onChange={(event) => {
                const next = Number(event.target.value);
                setLevel(next);
                setPoints(LEVELS.find((item) => item.level === next)?.points ?? 100);
              }}
              className="input"
            >
              {LEVELS.map((item) => (
                <option key={item.level} value={item.level}>
                  {item.level} · {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="label">Poin dasar / maksimum</label>
          <input
            name="base_points"
            type="number"
            min={0}
            max={10000}
            value={points}
            onChange={(event) => setPoints(Number(event.target.value))}
            className="input"
            required
          />
        </div>

        {type === "multiple_choice" && (
          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">
              Opsi jawaban
            </p>
            <div className="mt-2 space-y-2">
              {["A", "B", "C", "D", "E"].map((label) => (
                <div key={label} className="flex items-center gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-surface-2 text-[11px] font-bold text-ink-600">
                    {label}
                  </span>
                  <input
                    name={`option_${label}`}
                    defaultValue={optionText(label)}
                    className="input py-1.5 text-sm"
                    placeholder={`Opsi ${label}${label === "E" ? " (opsional)" : ""}`}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3">
              <label className="label text-[10px]">Jawaban benar</label>
              <select
                name="correct_label"
                defaultValue={String(answer.option_label ?? "A").toUpperCase()}
                className="input py-1.5 text-sm"
              >
                {["A", "B", "C", "D", "E"].map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {type === "true_false" && (
          <div>
            <label className="label">Jawaban benar</label>
            <select
              name="tf_correct"
              defaultValue={answer.value === false ? "false" : "true"}
              className="input"
            >
              <option value="true">Benar</option>
              <option value="false">Salah</option>
            </select>
          </div>
        )}

        {(type === "essay" || type === "case_study") && (
          <div className="space-y-3 rounded-xl border border-line bg-surface p-3">
            <div>
              <label className="label text-[10px]">Contoh jawaban ideal</label>
              <textarea
                name="sample_answer"
                defaultValue={
                  typeof answer.sample_answer === "string" ? answer.sample_answer : ""
                }
                rows={3}
                className="input resize-y text-sm"
              />
            </div>
            <div>
              <label className="label text-[10px]">
                Kata kunci (pisahkan dengan koma)
              </label>
              <input
                name="expected_keywords"
                defaultValue={keywords}
                className="input py-1.5 text-sm"
                placeholder="langkah, bukti, evaluasi"
              />
            </div>
            <div>
              <label className="label text-[10px]">Rubrik JSON (opsional)</label>
              <textarea
                name="rubric_json"
                defaultValue={key?.rubric ? JSON.stringify(key.rubric, null, 2) : ""}
                rows={4}
                className="input resize-y font-mono text-[11px]"
                placeholder='{"criteria":[{"key":"masalah","label":"Identifikasi","max":40}]}'
              />
            </div>
          </div>
        )}

        <div>
          <label className="label">Penjelasan / pembahasan</label>
          <textarea
            name="explanation"
            defaultValue={key?.explanation ?? ""}
            rows={2}
            className="input resize-y text-sm"
          />
        </div>

        <div>
          <label className="label">Referensi sumber</label>
          <input
            name="source_reference"
            defaultValue={key?.source_reference ?? ""}
            className="input py-1.5 text-sm"
            placeholder="Contoh: SOP Keuangan §4.2"
          />
        </div>

        </div>

        <div className="shrink-0 space-y-2.5 border-t border-line bg-white px-4 py-3 sm:px-5">
          {state?.error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {state.error}
            </div>
          )}
          {state?.success && (
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> {state.success}
            </div>
          )}

          <button type="submit" className="btn-primary w-full" disabled={pending}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {initial ? "Simpan perubahan" : "Simpan soal"}
          </button>
        </div>
        </form>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
      <p className="font-mono text-lg font-extrabold text-ink-950">{value}</p>
      <p className="text-[10px] uppercase tracking-wider text-ink-400">{label}</p>
    </div>
  );
}
