"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  bulkCreateQuestionsAction,
  saveQuestionAction,
  toggleQuestionAction,
  type ManageState,
} from "@/actions/questions";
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

      {editing && (
        <QuestionEditor
          key={editing.id}
          initial={editing}
          categories={categories}
          onClose={closeEditor}
        />
      )}

      {creating && (
        <BulkQuestionModal categories={categories} onClose={closeEditor} />
      )}
    </div>
  );
}

type OptionLabel = "A" | "B" | "C" | "D" | "E";
const OPTION_LABELS: OptionLabel[] = ["A", "B", "C", "D", "E"];

type QuestionDraft = {
  uid: string;
  category_id: string;
  question_text: string;
  question_type: QuestionType;
  difficulty_level: number;
  base_points: number;
  options: Record<OptionLabel, string>;
  correct_label: string;
  tf_correct: "true" | "false";
  sample_answer: string;
  expected_keywords: string;
  rubric_json: string;
  explanation: string;
  source_reference: string;
};

let draftSeq = 0;
function nextDraftUid() {
  draftSeq += 1;
  return `draft-${draftSeq}`;
}

function createEmptyDraft(
  categoryId: string,
  template?: Pick<
    QuestionDraft,
    "category_id" | "question_type" | "difficulty_level" | "base_points"
  >,
): QuestionDraft {
  return {
    uid: nextDraftUid(),
    category_id: template?.category_id ?? categoryId,
    question_text: "",
    question_type: template?.question_type ?? "multiple_choice",
    difficulty_level: template?.difficulty_level ?? 1,
    base_points: template?.base_points ?? LEVELS[0].points,
    options: { A: "", B: "", C: "", D: "", E: "" },
    correct_label: "A",
    tf_correct: "true",
    sample_answer: "",
    expected_keywords: "",
    rubric_json: "",
    explanation: "",
    source_reference: "",
  };
}

function draftFromQuestion(item: QuestionListItem): QuestionDraft {
  const key = normalizeKey(item.question_answer_keys ?? null);
  const answer = (key?.answer_data ?? {}) as Record<string, unknown>;
  const sortedOptions = [...(item.question_options ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order,
  );
  const optionText = (label: OptionLabel) =>
    sortedOptions.find((option) => option.option_label === label)?.option_text ?? "";

  return {
    uid: item.id,
    category_id: item.category_id,
    question_text: item.question_text,
    question_type: item.question_type,
    difficulty_level: item.difficulty_level,
    base_points: item.base_points,
    options: {
      A: optionText("A"),
      B: optionText("B"),
      C: optionText("C"),
      D: optionText("D"),
      E: optionText("E"),
    },
    correct_label: String(answer.option_label ?? "A").toUpperCase(),
    tf_correct: answer.value === false ? "false" : "true",
    sample_answer: typeof answer.sample_answer === "string" ? answer.sample_answer : "",
    expected_keywords: Array.isArray(answer.expected_keywords)
      ? (answer.expected_keywords as string[]).join(", ")
      : "",
    rubric_json: key?.rubric ? JSON.stringify(key.rubric, null, 2) : "",
    explanation: key?.explanation ?? "",
    source_reference: key?.source_reference ?? "",
  };
}

function useModalEffects(onClose: () => void) {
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
}

function ModalShell({
  title,
  subtitle,
  badge,
  maxWidthClass = "max-w-xl",
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  badge?: string;
  maxWidthClass?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useModalEffects(onClose);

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
        className={cn(
          "card flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden p-0 shadow-[0_36px_90px_-36px_rgba(23,23,23,0.55)] sm:max-h-[calc(100dvh-3rem)]",
          maxWidthClass,
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 id="question-editor-title" className="font-bold text-ink-950">
                {title}
              </h2>
              {badge && (
                <span className="badge border-brand-200 bg-brand-50 text-brand-600">
                  {badge}
                </span>
              )}
            </div>
            <p className="truncate text-xs text-ink-500">{subtitle}</p>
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

        {children}
      </div>
    </div>
  );
}

function QuestionEditor({
  initial,
  categories,
  onClose,
}: {
  initial: QuestionListItem;
  categories: Category[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ManageState, FormData>(
    saveQuestionAction,
    null,
  );
  const [draft, setDraft] = useState<QuestionDraft>(() => draftFromQuestion(initial));

  const patchDraft = (patch: Partial<QuestionDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  return (
    <ModalShell
      title="Edit soal"
      subtitle={`${initial.question_text.slice(0, 48)}...`}
      onClose={onClose}
    >
      <form action={action} className="flex min-h-0 flex-1 flex-col">
        <input type="hidden" name="question_id" value={initial.id} />

        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          <QuestionFields
            draft={draft}
            categories={categories}
            onChange={patchDraft}
            withNames
          />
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
            Simpan perubahan
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function BulkQuestionModal({
  categories,
  onClose,
}: {
  categories: Category[];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ManageState, FormData>(
    bulkCreateQuestionsAction,
    null,
  );
  const defaultCategoryId = categories[0]?.id ?? "";
  const [drafts, setDrafts] = useState<QuestionDraft[]>(() => [
    createEmptyDraft(defaultCategoryId),
  ]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state?.success) {
      setDrafts([createEmptyDraft(defaultCategoryId)]);
      setCollapsed({});
    }
  }, [state?.success, defaultCategoryId]);

  const addDraft = () => {
    if (drafts.length >= 50) return;
    const last = drafts[drafts.length - 1];
    const next = createEmptyDraft(defaultCategoryId, last);
    setDrafts((prev) => [...prev, next]);
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    });
  };

  const removeDraft = (uid: string) => {
    if (drafts.length <= 1) return;
    setDrafts((prev) => prev.filter((item) => item.uid !== uid));
  };

  const updateDraft = (uid: string, patch: Partial<QuestionDraft>) => {
    setDrafts((prev) =>
      prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item)),
    );
  };

  const toggleCollapse = (uid: string) => {
    setCollapsed((prev) => ({ ...prev, [uid]: !prev[uid] }));
  };

  return (
    <ModalShell
      title="Soal baru"
      subtitle="Isi satu atau beberapa soal sekaligus sebelum disimpan."
      badge={`${drafts.length} soal`}
      maxWidthClass="max-w-2xl"
      onClose={onClose}
    >
      <form action={action} className="flex min-h-0 flex-1 flex-col">
        <input type="hidden" name="items" value={JSON.stringify(drafts)} />

        <div
          ref={scrollRef}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5"
        >
          {drafts.map((draft, index) => {
            const isCollapsed = Boolean(collapsed[draft.uid]);
            const levelInfo = LEVELS.find((item) => item.level === draft.difficulty_level);
            return (
              <div
                key={draft.uid}
                className="rounded-xl border border-line bg-surface/60 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCollapse(draft.uid)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span className="badge border-line bg-white font-mono text-ink-700">
                      #{index + 1}
                    </span>
                    <span className="truncate text-xs font-semibold text-ink-800">
                      {draft.question_text.trim()
                        ? draft.question_text.trim()
                        : `${TYPE_LABEL[draft.question_type]} · L${draft.difficulty_level} ${levelInfo?.name ?? ""}`}
                    </span>
                    {isCollapsed ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                    ) : (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                    )}
                  </button>

                  {drafts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeDraft(draft.uid)}
                      className="btn-ghost btn-sm shrink-0 text-rose-600"
                      title={`Hapus soal #${index + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {!isCollapsed && (
                  <div className="mt-3 space-y-3.5 border-t border-line pt-3">
                    <QuestionFields
                      draft={draft}
                      categories={categories}
                      onChange={(patch) => updateDraft(draft.uid, patch)}
                    />
                  </div>
                )}
              </div>
            );
          })}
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={addDraft}
              disabled={pending || drafts.length >= 50}
              className="btn-secondary flex-1 sm:flex-none"
            >
              <Plus className="h-4 w-4" />
              Tambah soal
            </button>
            <button type="submit" className="btn-primary flex-1" disabled={pending}>
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {drafts.length === 1 ? "Simpan soal" : `Simpan ${drafts.length} soal`}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

function QuestionFields({
  draft,
  categories,
  onChange,
  withNames = false,
}: {
  draft: QuestionDraft;
  categories: Category[];
  onChange: (patch: Partial<QuestionDraft>) => void;
  withNames?: boolean;
}) {
  return (
    <>
      <div>
        <label className="label">Kategori</label>
        <select
          name={withNames ? "category_id" : undefined}
          value={draft.category_id}
          onChange={(event) => onChange({ category_id: event.target.value })}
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
          name={withNames ? "question_text" : undefined}
          value={draft.question_text}
          onChange={(event) => onChange({ question_text: event.target.value })}
          rows={3}
          maxLength={5000}
          required
          minLength={5}
          className="input resize-y"
          placeholder="Tulis pertanyaan yang jelas dan tidak ambigu..."
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <label className="label">Tipe</label>
          <select
            name={withNames ? "question_type" : undefined}
            value={draft.question_type}
            onChange={(event) =>
              onChange({ question_type: event.target.value as QuestionType })
            }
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
            name={withNames ? "difficulty_level" : undefined}
            value={draft.difficulty_level}
            onChange={(event) => {
              const next = Number(event.target.value);
              onChange({
                difficulty_level: next,
                base_points: LEVELS.find((item) => item.level === next)?.points ?? 100,
              });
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
        <div className="col-span-2 sm:col-span-1">
          <label className="label">Poin dasar</label>
          <input
            name={withNames ? "base_points" : undefined}
            type="number"
            min={0}
            max={10000}
            value={draft.base_points}
            onChange={(event) => onChange({ base_points: Number(event.target.value) })}
            className="input"
            required
          />
        </div>
      </div>

      {draft.question_type === "multiple_choice" && (
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">
            Opsi jawaban
          </p>
          <div className="mt-2 space-y-2">
            {OPTION_LABELS.map((label) => (
              <div key={label} className="flex items-center gap-2">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-surface-2 text-[11px] font-bold text-ink-600">
                  {label}
                </span>
                <input
                  name={withNames ? `option_${label}` : undefined}
                  value={draft.options[label]}
                  onChange={(event) =>
                    onChange({
                      options: { ...draft.options, [label]: event.target.value },
                    })
                  }
                  className="input py-1.5 text-sm"
                  placeholder={`Opsi ${label}${label === "E" ? " (opsional)" : ""}`}
                />
              </div>
            ))}
          </div>
          <div className="mt-3">
            <label className="label text-[10px]">Jawaban benar</label>
            <select
              name={withNames ? "correct_label" : undefined}
              value={draft.correct_label}
              onChange={(event) => onChange({ correct_label: event.target.value })}
              className="input py-1.5 text-sm"
            >
              {OPTION_LABELS.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {draft.question_type === "true_false" && (
        <div>
          <label className="label">Jawaban benar</label>
          <select
            name={withNames ? "tf_correct" : undefined}
            value={draft.tf_correct}
            onChange={(event) =>
              onChange({ tf_correct: event.target.value as "true" | "false" })
            }
            className="input"
          >
            <option value="true">Benar</option>
            <option value="false">Salah</option>
          </select>
        </div>
      )}

      {(draft.question_type === "essay" || draft.question_type === "case_study") && (
        <div className="space-y-3 rounded-xl border border-line bg-surface p-3">
          <div>
            <label className="label text-[10px]">Contoh jawaban ideal</label>
            <textarea
              name={withNames ? "sample_answer" : undefined}
              value={draft.sample_answer}
              onChange={(event) => onChange({ sample_answer: event.target.value })}
              rows={3}
              className="input resize-y text-sm"
            />
          </div>
          <div>
            <label className="label text-[10px]">
              Kata kunci (pisahkan dengan koma)
            </label>
            <input
              name={withNames ? "expected_keywords" : undefined}
              value={draft.expected_keywords}
              onChange={(event) => onChange({ expected_keywords: event.target.value })}
              className="input py-1.5 text-sm"
              placeholder="langkah, bukti, evaluasi"
            />
          </div>
          <div>
            <label className="label text-[10px]">Rubrik JSON (opsional)</label>
            <textarea
              name={withNames ? "rubric_json" : undefined}
              value={draft.rubric_json}
              onChange={(event) => onChange({ rubric_json: event.target.value })}
              rows={3}
              className="input resize-y font-mono text-[11px]"
              placeholder='{"criteria":[{"key":"masalah","label":"Identifikasi","max":40}]}'
            />
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Penjelasan / pembahasan</label>
          <textarea
            name={withNames ? "explanation" : undefined}
            value={draft.explanation}
            onChange={(event) => onChange({ explanation: event.target.value })}
            rows={2}
            className="input resize-y text-sm"
          />
        </div>

        <div>
          <label className="label">Referensi sumber</label>
          <input
            name={withNames ? "source_reference" : undefined}
            value={draft.source_reference}
            onChange={(event) => onChange({ source_reference: event.target.value })}
            className="input py-1.5 text-sm"
            placeholder="Contoh: SOP Keuangan §4.2"
          />
        </div>
      </div>
    </>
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
