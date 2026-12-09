"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlarmClock,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  Crown,
  Flame,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { Countdown } from "@/components/countdown";
import { Leaderboard, Podium } from "@/components/leaderboard";
import { RoomStatusPill, RoundStatusPill, TeamRoundPill } from "@/components/status-pill";
import { createClient } from "@/lib/supabase/client";
import { readError } from "@/lib/errors";
import {
  LEVELS,
  TYPE_LABEL,
  type QuestionItemPayload,
  type QuestionPayload,
  type QuestionType,
  type ReviewPayload,
  type RoomState,
} from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

type StoredSession = {
  participant_id: string;
  room_id: string;
  room_code: string;
  display_name: string;
  token: string;
};

const storageKey = (code: string) => `aq:participant:${code}`;

export function PlayClient() {
  const params = useSearchParams();
  const router = useRouter();
  const code = (params.get("code") ?? "").toUpperCase();

  const [session, setSession] = useState<StoredSession | null>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<RoomState | null>(null);
  const [question, setQuestion] = useState<QuestionPayload | null>(null);
  const [review, setReview] = useState<ReviewPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [answersById, setAnswersById] = useState<Record<string, string>>({});
  const reviewRound = useRef<string | null>(null);

  useEffect(() => {
    if (!code) return;
    try {
      const raw = localStorage.getItem(storageKey(code));
      if (!raw) {
        router.replace(`/join?code=${encodeURIComponent(code)}`);
        return;
      }
      setSession(JSON.parse(raw) as StoredSession);
      setReady(true);
    } catch {
      router.replace(`/join?code=${encodeURIComponent(code)}`);
    }
  }, [code, router]);

  const refresh = useCallback(async () => {
    if (!code) return;
    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc("get_room_state", {
      p_room_code: code,
    });
    if (rpcError) {
      setError(readError(rpcError));
      return;
    }
    setState(data as RoomState);
    setError(null);
  }, [code]);

  useEffect(() => {
    if (!ready) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(timer);
  }, [ready, refresh]);

  const roomId = state?.room?.id;

  useEffect(() => {
    if (!roomId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`play-room-${roomId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
        () => void refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rounds", filter: `room_id=eq.${roomId}` },
        () => void refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "team_rounds", filter: `room_id=eq.${roomId}` },
        () => void refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "scores", filter: `room_id=eq.${roomId}` },
        () => void refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "teams", filter: `room_id=eq.${roomId}` },
        () => void refresh(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomId, refresh]);

  const teamRoundId = state?.round?.team_round_id ?? null;
  const roundStatus = state?.round?.status ?? null;
  const isMyTurn = state?.round?.is_my_turn ?? false;
  const teamReviewOpened = state?.round?.team_review_opened ?? false;
  const showReview =
    teamReviewOpened || roundStatus === "review" || roundStatus === "finished";

  useEffect(() => {
    setNotice(null);
  }, [roundStatus, teamRoundId, isMyTurn]);

  useEffect(() => {
    if (!teamRoundId) {
      setQuestion(null);
      return;
    }
    const canSeeQuestion =
      roundStatus === "review" ||
      roundStatus === "finished" ||
      (roundStatus === "answering" && isMyTurn);
    if (!canSeeQuestion) {
      setQuestion(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("get_my_question", {
        p_team_round_id: teamRoundId,
      });
      if (!cancelled && !rpcError) setQuestion(data as QuestionPayload);
    })();
    return () => {
      cancelled = true;
    };
  }, [teamRoundId, roundStatus, isMyTurn]);

  const roundId = state?.round?.id ?? null;
  const serverTime = state?.server_time ?? null;

  useEffect(() => {
    if (!roundId || !showReview) {
      setReview(null);
      reviewRound.current = null;
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("get_review_round", {
        p_round_id: roundId,
      });
      if (!cancelled && !rpcError) {
        setReview(data as ReviewPayload);
        reviewRound.current = roundId;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roundId, showReview, serverTime]);

  useEffect(() => {
    setAnswersById({});
  }, [teamRoundId]);

  const questionItems = useMemo<QuestionItemPayload[]>(() => {
    if (!question) return [];
    if (question.questions && question.questions.length > 0) {
      return question.questions;
    }
    return [
      {
        round_question_id: "",
        sequence: 1,
        ...question.question,
      },
    ];
  }, [question]);

  function buildAnswerPayload(type: QuestionType, raw: string) {
    if (type === "multiple_choice") return { option_label: raw };
    if (type === "true_false") return { value: raw === "true" };
    return { text: raw.trim() };
  }

  async function chooseLevel(level: number) {
    if (!teamRoundId) return;
    setBusy(`level-${level}`);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("select_difficulty", {
      p_team_round_id: teamRoundId,
      p_level: level,
    });
    setBusy(null);
    if (rpcError) {
      setError(readError(rpcError));
      return;
    }
    setNotice(`Level ${level} dipilih. Menunggu moderator membuka pengerjaan.`);
    void refresh();
  }

  async function submitAnswer() {
    if (!teamRoundId || !question || questionItems.length === 0) return;

    for (let idx = 0; idx < questionItems.length; idx += 1) {
      const item = questionItems[idx];
      const key = item.round_question_id || String(item.sequence);
      const val = answersById[key] ?? "";
      const prefix = questionItems.length > 1 ? `Soal #${item.sequence}: ` : "";
      if (item.type === "multiple_choice") {
        if (!val) {
          setError(`${prefix}Pilih salah satu opsi terlebih dahulu.`);
          return;
        }
      } else if (item.type === "true_false") {
        if (!val) {
          setError(`${prefix}Pilih Benar atau Salah.`);
          return;
        }
      } else if (val.trim().length === 0) {
        setError(`${prefix}Jawaban tidak boleh kosong.`);
        return;
      }
    }

    const answerData =
      question.questions && question.questions.length > 0
        ? {
            answers: questionItems.map((item) => ({
              round_question_id: item.round_question_id,
              data: buildAnswerPayload(
                item.type,
                answersById[item.round_question_id] ?? "",
              ),
            })),
          }
        : buildAnswerPayload(
            questionItems[0].type,
            answersById[String(questionItems[0].sequence)] ?? "",
          );

    setBusy("submit");
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("submit_answer", {
      p_team_round_id: teamRoundId,
      p_answer_data: answerData,
    });
    setBusy(null);
    if (rpcError) {
      setError(readError(rpcError));
      return;
    }
    setNotice("Jawaban terkirim. Tunggu moderator membuka giliran berikutnya.");
    void refresh();
  }

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
      </div>
    );
  }

  if (!session) return null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-5 sm:px-5">
      <header className="sticky top-0 z-30 -mx-4 mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white/90 px-4 py-3 backdrop-blur-xl sm:-mx-5 sm:px-5">
        <Brand />
        <div className="flex flex-wrap items-center gap-2">
          {state && <RoomStatusPill status={state.room.status} />}
          <span className="badge border-line-strong bg-surface font-mono text-ink-800">
            {code}
          </span>
          <Link href="/join" className="btn-ghost btn-sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Keluar
          </Link>
        </div>
      </header>

      {state && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-500 text-sm font-extrabold text-white">
              {session.display_name.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <p className="text-sm font-bold text-ink-950">{session.display_name}</p>
              <p className="text-[11px] text-ink-500">
                {state.me?.team_name ?? "Belum masuk tim"}
                {state.me?.is_representative ? " · perwakilan" : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs text-ink-500">
            <span>
              Ronde{" "}
              <strong className="text-ink-950">
                {state.room.current_round_number}
              </strong>
            </span>
            {state.round && <RoundStatusPill status={state.round.status} />}
            <button
              type="button"
              onClick={() => void refresh()}
              className="btn-ghost btn-sm"
              aria-label="Muat ulang"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {!state ? (
        <div className="card grid place-items-center p-16">
          <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
          <p className="mt-3 text-sm text-ink-500">Memuat state room...</p>
        </div>
      ) : state.room.status === "finished" ? (
        <FinishedRoom state={state} />
      ) : !state.me?.team_id ? (
        <WaitingForTeam state={state} />
      ) : showReview ? (
        <ReviewPanel
          state={state}
          review={review}
          question={question}
          items={questionItems}
          roundEnded={state.round?.status === "finished"}
        />
      ) : state.round?.status === "selecting" ? (
        <LevelSelect
          state={state}
          busy={busy}
          onPick={(level) => void chooseLevel(level)}
        />
      ) : state.round?.status === "answering" ? (
        <AnswerPanel
          state={state}
          question={question}
          items={questionItems}
          busy={busy}
          answersById={answersById}
          onChangeAnswer={(key, value) =>
            setAnswersById((prev) => ({ ...prev, [key]: value }))
          }
          onSubmit={() => void submitAnswer()}
        />
      ) : (
        <WaitingForRound state={state} />
      )}
    </main>
  );
}

function WaitingForTeam({ state }: { state: RoomState }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="card p-6">
        <span className="badge border-sky-200 bg-sky-50 text-sky-700">
          <Users className="h-3.5 w-3.5" /> Lobby
        </span>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-ink-950">
          Menunggu penempatan tim
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">
          Anda sudah bergabung di room <strong className="text-ink-950">{state.room.name}</strong>.
          Moderator akan memasukkan Anda ke salah satu tim. Halaman ini
          memperbarui otomatis.
        </p>

        {state.round &&
          (state.round.status === "selecting" || state.round.status === "answering") && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-left text-xs leading-relaxed text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Ronde sudah berjalan, tetapi Anda belum masuk tim. Minta moderator
                menempatkan Anda ke tim — pilihan level dan soal baru muncul setelah itu.
              </span>
            </div>
          )}

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Tim" value={`${state.teams.length}/${state.room.max_teams}`} />
          <Stat label="Ronde" value={String(state.room.current_round_number)} />
          <Stat label="Durasi" value={`${state.room.duration_seconds}s`} />
        </div>
      </div>

      <div className="card p-5">
        <h2 className="section-title">Tim di room</h2>
        <div className="mt-4 space-y-2">
          {state.teams.length === 0 && (
            <p className="text-sm text-ink-400">Belum ada tim.</p>
          )}
          {state.teams.map((team) => (
            <div
              key={team.id}
              className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2.5"
            >
              <span className="text-sm font-medium text-ink-950">{team.name}</span>
              <span className="text-xs text-ink-500">{team.members} anggota</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LevelSelect({
  state,
  busy,
  onPick,
}: {
  state: RoomState;
  busy: string | null;
  onPick: (level: number) => void;
}) {
  const selectedLevel = state.round?.selected_level ?? null;
  const [showChoices, setShowChoices] = useState(false);

  useEffect(() => {
    if (selectedLevel) setShowChoices(false);
  }, [selectedLevel]);

  const flipped = Boolean(selectedLevel) && !showChoices;
  const chosen = LEVELS.find((level) => level.level === selectedLevel) ?? null;

  return (
    <div className="space-y-4">
      <div className="flip-scene">
        <div className="flip-inner" data-flipped={flipped ? "true" : "false"}>
          <div className="flip-face card p-6" aria-hidden={flipped}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="badge border-sky-200 bg-sky-50 text-sky-700">
                  <Crown className="h-3.5 w-3.5" /> Ronde {state.round?.number} · Pilih level
                </span>
                <h1 className="mt-3 text-2xl font-extrabold text-ink-950">
                  Pilih tingkat kesulitan tim
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-ink-500">
                  Semakin tinggi level, semakin besar poin. Pilihan dapat diubah
                  selama tahap ini belum ditutup moderator.
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface px-4 py-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-ink-400">
                  Sudah memilih
                </p>
                <p className="mt-1 font-mono text-xl font-extrabold text-brand-500">
                  {state.teams.filter((team) => team.selected_level).length}/
                  {state.teams.length}
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {LEVELS.map((level) => {
                const active = selectedLevel === level.level;
                return (
                  <button
                    key={level.level}
                    type="button"
                    onClick={() => {
                      setShowChoices(false);
                      onPick(level.level);
                    }}
                    disabled={busy !== null}
                    className={cn(
                      "group rounded-2xl border p-4 text-left transition",
                      active
                        ? "border-brand-400 bg-brand-50"
                        : "border-line bg-surface hover:border-line-strong hover:bg-surface-2",
                      busy === `level-${level.level}` && "opacity-70",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "grid h-9 w-9 place-items-center rounded-xl text-sm font-extrabold",
                          active
                            ? "bg-brand-500 text-white"
                            : "bg-surface-2 text-ink-600",
                        )}
                      >
                        {level.level}
                      </span>
                      {active ? (
                        <CheckCircle2 className="h-5 w-5 text-brand-500" />
                      ) : (
                        <span className="text-xs font-bold text-ink-500">
                          {formatNumber(level.points)} poin
                        </span>
                      )}
                    </div>
                    <p className="mt-3 font-bold text-ink-950">{level.name}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-500">
                      {level.description}
                    </p>
                    {active && (
                      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-brand-500">
                        Pilihan tim saat ini
                      </p>
                    )}
                    {busy === `level-${level.level}` && (
                      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-ink-500">
                        <Loader2 className="h-3 w-3 animate-spin" /> Menyimpan...
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            {!state.me?.is_representative && (
              <p className="mt-4 text-xs text-ink-400">
                Semua anggota tim boleh memilih level dan menjawab soal. Skor tim
                dihitung dari rata-rata jawaban seluruh anggota.
              </p>
            )}
          </div>

          <div className="flip-face flip-face-back card p-6" aria-hidden={!flipped}>
            <div className="mx-auto flex max-w-md flex-col items-center py-6 text-center">
              <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-500 text-white shadow-[0_18px_40px_-18px_rgba(255,23,68,0.75)]">
                <CheckCircle2 className="h-8 w-8" />
              </span>
              <span className="eyebrow mt-6">Level tim terkunci</span>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink-950">
                Level {selectedLevel}
                {chosen ? ` · ${chosen.name}` : ""}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">
                {chosen ? `${formatNumber(chosen.points)} poin per soal. ` : ""}
                Pilihan ini sudah tersimpan. Tunggu moderator membuka giliran tim
                Anda, lalu kartu ini akan berputar menampilkan soal.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <span className="badge border-amber-200 bg-amber-50 text-amber-700">
                  <AlarmClock className="h-3.5 w-3.5" /> Menunggu moderator
                </span>
                <button
                  type="button"
                  onClick={() => setShowChoices(true)}
                  disabled={busy !== null}
                  className="btn-secondary btn-sm"
                >
                  Ganti level
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Leaderboard rows={state.leaderboard} highlightTeamId={state.me?.team_id} />
    </div>
  );
}

function AnswerPanel({
  state,
  question,
  items,
  busy,
  answersById,
  onChangeAnswer,
  onSubmit,
}: {
  state: RoomState;
  question: QuestionPayload | null;
  items: QuestionItemPayload[];
  busy: string | null;
  answersById: Record<string, string>;
  onChangeAnswer: (key: string, value: string) => void;
  onSubmit: () => void;
}) {
  const paused = state.room.status === "paused" || Boolean(state.round?.paused_at);
  const submitted = state.round?.has_submitted ?? false;
  const skipped = state.round?.team_round_status === "skipped";
  const turnStatus = state.round?.team_round_status ?? null;
  const isMyTurn = state.round?.is_my_turn ?? false;

  if (skipped) {
    return (
      <div className="card grid place-items-center p-14 text-center">
        <AlarmClock className="h-9 w-9 text-amber-700" />
        <p className="mt-3 font-bold text-ink-950">Tim ini dilewati pada ronde ini</p>
        <p className="mt-1 max-w-md text-sm text-ink-500">
          Level belum dipilih sebelum moderator membuka pengerjaan, sehingga tim
          tidak menerima soal. Tunggu ronde berikutnya atau hubungi moderator.
        </p>
        <div className="mt-6 w-full max-w-md">
          <Leaderboard rows={state.leaderboard} highlightTeamId={state.me?.team_id} />
        </div>
      </div>
    );
  }

  if (turnStatus === "submitted") {
    return <TurnResult state={state} variant="submitted" />;
  }

  if (turnStatus === "timeout") {
    return <TurnResult state={state} variant="timeout" />;
  }

  if (submitted) {
    return <MemberSubmitted state={state} />;
  }

  if (!isMyTurn) {
    return <WaitingTurn state={state} />;
  }

  if (!question || items.length === 0) {
    return (
      <div className="card grid place-items-center p-14">
        <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        <p className="mt-3 text-sm text-ink-500">Mengambil soal tim...</p>
      </div>
    );
  }

  const totalPoints = items.reduce((sum, item) => sum + item.base_points, 0);

  return (
    <div className="animate-flip-in grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5 py-4">
          <div className="flex items-center gap-2">
            <RoundStatusPill status="answering" />
            <span className="text-xs text-ink-500">
              Level {items[0].difficulty_level} · {items.length} soal ·{" "}
              {formatNumber(totalPoints)} poin
            </span>
          </div>
          <Countdown
            endsAt={question.ends_at}
            serverTime={question.server_time}
            paused={paused}
            compact
          />
        </div>

        <div className="p-5 sm:p-6">
          <div className="space-y-6">
            {items.map((item) => {
              const key = item.round_question_id || String(item.sequence);
              const value = answersById[key] ?? "";
              return (
                <div
                  key={key}
                  className={cn(
                    items.length > 1 && "border-b border-line pb-6 last:border-0 last:pb-0",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                      {items.length > 1 ? `Soal #${item.sequence} · ` : ""}
                      {TYPE_LABEL[item.type]}
                    </p>
                    <span className="text-xs font-semibold text-brand-500">
                      {formatNumber(item.base_points)} poin
                    </span>
                  </div>
                  <h1 className="mt-2 text-lg font-semibold leading-relaxed text-ink-950 sm:text-xl">
                    {item.text}
                  </h1>

                  {!submitted && (
                    <div className="mt-4">
                      {item.type === "multiple_choice" && (
                        <div className="grid gap-2.5">
                          {item.options.map((option) => {
                            const active = value === option.label;
                            return (
                              <button
                                key={option.label}
                                type="button"
                                onClick={() => onChangeAnswer(key, option.label)}
                                disabled={paused || busy === "submit"}
                                className={cn(
                                  "flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition",
                                  active
                                    ? "border-brand-400 bg-brand-50"
                                    : "border-line bg-surface hover:border-line-strong",
                                )}
                              >
                                <span
                                  className={cn(
                                    "grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-extrabold",
                                    active
                                      ? "bg-brand-500 text-white"
                                      : "bg-surface-2 text-ink-600",
                                  )}
                                >
                                  {option.label}
                                </span>
                                <span className="text-sm leading-relaxed text-ink-800">
                                  {option.text}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {item.type === "true_false" && (
                        <div className="grid grid-cols-2 gap-3">
                          {[
                            { value: "true", label: "Benar", icon: Check },
                            { value: "false", label: "Salah", icon: XCircle },
                          ].map((option) => {
                            const active = value === option.value;
                            return (
                              <button
                                key={option.value}
                                type="button"
                                onClick={() => onChangeAnswer(key, option.value)}
                                disabled={paused || busy === "submit"}
                                className={cn(
                                  "rounded-xl border px-4 py-5 text-center transition",
                                  active
                                    ? "border-brand-400 bg-brand-50"
                                    : "border-line bg-surface hover:border-line-strong",
                                )}
                              >
                                <option.icon
                                  className={cn(
                                    "mx-auto h-6 w-6",
                                    active ? "text-brand-500" : "text-ink-500",
                                  )}
                                />
                                <span className="mt-2 block font-bold text-ink-950">
                                  {option.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {(item.type === "essay" || item.type === "case_study") && (
                        <div>
                          <label htmlFor={`essay-${key}`} className="label">
                            Jawabanmu
                          </label>
                          <textarea
                            id={`essay-${key}`}
                            value={value}
                            onChange={(event) => onChangeAnswer(key, event.target.value)}
                            disabled={paused || busy === "submit"}
                            rows={6}
                            maxLength={item.type === "essay" ? 5000 : 10000}
                            placeholder="Tulis jawaban yang runtut: identifikasi masalah, langkah, dan justifikasi."
                            className="input resize-y leading-relaxed"
                          />
                          <p className="mt-1.5 text-right text-[11px] text-ink-400">
                            {value.length}/{item.type === "essay" ? 5000 : 10000}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-6">
            <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs leading-relaxed text-sky-800">
              Semua anggota tim menjawab soal ini masing-masing. Skor tim adalah
              rata-rata jawaban seluruh anggota.
            </div>
            <button
              type="button"
              onClick={onSubmit}
              disabled={paused || busy === "submit"}
              className="btn-primary w-full py-3"
            >
              {busy === "submit" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Mengirim...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />{" "}
                  {items.length > 1
                    ? `Kirim ${items.length} jawaban`
                    : "Kirim jawabanku"}
                </>
              )}
            </button>
            <p className="mt-2 text-center text-[11px] text-ink-400">
              Jawaban tidak dapat diubah setelah dikirim. Giliran tim selesai
              setelah semua anggota mengirim.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="card p-5">
          <h2 className="section-title">Status tim</h2>
          <div className="mt-3 space-y-2">
            {state.teams.map((team) => (
              <div
                key={team.id}
                className={cn(
                  "flex items-center justify-between rounded-lg border px-3 py-2 text-sm",
                  team.id === state.me?.team_id
                    ? "border-brand-200 bg-brand-50"
                    : "border-line bg-surface",
                )}
              >
                <span className="truncate text-ink-800">{team.name}</span>
                <span className="text-[11px] text-ink-400">
                  {team.members} anggota
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-500">
            <span>Giliran selesai</span>
            <span className="font-mono font-bold text-ink-800">
              {state.progress.turns_done ?? state.progress.teams_terminal ?? 0}/
              {state.progress.turns_total ?? state.progress.teams_total ?? state.teams.length}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs text-brand-700">
            <span>Anggota tim sudah mengirim</span>
            <span className="font-mono font-bold">
              {state.round?.team_submitted_members ?? 0}/
              {state.round?.team_member_total ?? 1}
            </span>
          </div>
        </div>

        <Leaderboard
          rows={state.leaderboard}
          highlightTeamId={state.me?.team_id}
          compact
        />
      </div>
    </div>
  );
}

function TurnProgressBar({ state }: { state: RoomState }) {
  const total = state.round?.turn_total ?? state.progress.turns_total ?? state.teams.length;
  const done = state.progress.turns_done ?? state.round?.turns_done ?? 0;
  const order = state.round?.turn_order ?? null;

  return (
    <div>
      <div className="flex items-center justify-between text-[11px] text-ink-500">
        <span>{order ? `Giliran tim Anda ke-${order}` : "Urutan giliran"}</span>
        <span className="font-mono font-semibold">
          {done}/{total}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full rounded-full bg-brand-500 transition-all duration-500"
          style={{ width: `${total ? Math.min(100, (done / total) * 100) : 0}%` }}
        />
      </div>
    </div>
  );
}

function WaitingTurn({ state }: { state: RoomState }) {
  const activeName = state.round?.active_team_name ?? null;
  const order = state.round?.turn_order ?? null;
  const total = state.round?.turn_total ?? state.teams.length;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="card p-6 sm:p-8">
        <span className="badge border-sky-200 bg-sky-50 text-sky-700">
          <Users className="h-3.5 w-3.5" /> Giliran tim lain
        </span>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-ink-950">
          Menunggu giliran tim Anda
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
          {activeName ? (
            <>
              Sekarang <strong className="text-ink-950">{activeName}</strong> sedang
              mengerjakan soal.
            </>
          ) : (
            <>Moderator akan membuka giliran tim berikutnya.</>
          )}{" "}
          Tim Anda mendapat giliran <strong className="text-ink-950">{order ?? "-"}</strong>{" "}
          dari {total} tim.
        </p>

        <div className="mt-6 rounded-xl border border-line bg-surface px-4 py-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
            Sedang mengerjakan
          </p>
          <p className="mt-1 flex items-center gap-2 text-base font-bold text-ink-950">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 text-xs font-extrabold text-white">
              {(activeName ?? "?").slice(0, 2).toUpperCase()}
            </span>
            {activeName ?? "Menunggu moderator"}
          </p>
        </div>

        <div className="mt-5">
          <TurnProgressBar state={state} />
        </div>

        <p className="mt-4 text-xs leading-relaxed text-ink-400">
          Layar ini akan berputar menampilkan soal begitu moderator membuka giliran
          tim Anda. Siapkan tim dan jangan menutup halaman.
        </p>
      </div>

      <Leaderboard
        rows={state.leaderboard}
        highlightTeamId={state.me?.team_id}
        compact
      />
    </div>
  );
}

function MemberSubmitted({ state }: { state: RoomState }) {
  const submitted = state.round?.team_submitted_members ?? 0;
  const total =
    state.round?.team_member_total ??
    state.teams.find((team) => team.id === state.me?.team_id)?.members ??
    1;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="card border-sky-200 p-6 sm:p-8">
        <span className="badge border-sky-200 bg-sky-50 text-sky-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> Jawabanmu terkirim
        </span>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-ink-950">
          Menunggu anggota tim lain
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
          <strong className="text-ink-950">
            {submitted}/{total} anggota
          </strong>{" "}
          sudah mengirim jawaban. Giliran tim selesai setelah semua anggota
          mengirim atau waktu habis. Jawaban yang sudah dikirim tidak dapat
          diubah.
        </p>

        <div className="mt-6 rounded-xl border border-line bg-surface px-4 py-4">
          <div className="flex items-center justify-between text-xs text-ink-500">
            <span>Anggota tim</span>
            <span className="font-mono font-bold text-ink-800">
              {submitted}/{total}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-brand-500 transition-all duration-500"
              style={{
                width: `${total ? Math.min(100, (submitted / total) * 100) : 0}%`,
              }}
            />
          </div>
        </div>

        <div className="mt-5">
          <TurnProgressBar state={state} />
        </div>
      </div>

      <Leaderboard
        rows={state.leaderboard}
        highlightTeamId={state.me?.team_id}
        compact
      />
    </div>
  );
}

function TurnResult({
  state,
  variant,
}: {
  state: RoomState;
  variant: "submitted" | "timeout";
}) {
  const submitted = variant === "submitted";

  return (
    <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
      <div
        className={cn(
          "card p-6 sm:p-8",
          submitted ? "border-emerald-200" : "border-amber-200",
        )}
      >
        <span
          className={cn(
            "badge",
            submitted
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-amber-200 bg-amber-50 text-amber-700",
          )}
        >
          {submitted ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlarmClock className="h-3.5 w-3.5" />
          )}
          {submitted ? "Jawaban tim terkirim" : "Waktu habis"}
        </span>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-ink-950">
          {submitted ? "Giliran tim Anda selesai" : "Waktu tim Anda habis"}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
          {submitted
            ? "Semua anggota tim sudah mengirim jawaban. Tunggu moderator membuka pembahasan atau giliran tim berikutnya."
            : "Waktu habis sebelum semua anggota mengirim. Jawaban yang sudah masuk tetap dinilai; anggota yang belum mengirim dihitung 0 pada rata-rata tim."}
        </p>

        <div className="mt-6">
          <TurnProgressBar state={state} />
        </div>
      </div>

      <Leaderboard
        rows={state.leaderboard}
        highlightTeamId={state.me?.team_id}
        compact
      />
    </div>
  );
}

function ReviewPanel({
  state,
  review,
  question,
  items,
  roundEnded,
}: {
  state: RoomState;
  review: ReviewPayload | null;
  question: QuestionPayload | null;
  items: QuestionItemPayload[];
  roundEnded: boolean;
}) {
  if (!review) {
    return (
      <div className="card grid place-items-center p-14">
        <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        <p className="mt-3 text-sm text-ink-500">Membuka pembahasan...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="badge border-amber-200 bg-amber-50 text-amber-700">
              <Sparkles className="h-3.5 w-3.5" />{" "}
              {roundEnded ? "Ronde selesai" : "Pembahasan"}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-950">
              Ronde {review.round.number}
            </h1>
            <p className="mt-1 text-sm text-ink-500">
              Bandingkan jawaban, kunci, dan penjelasan. Nilai esai/studi kasus
              ditetapkan moderator.
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-ink-400">
              Tim selesai
            </p>
            <p className="font-mono text-xl font-extrabold text-ink-950">
              {state.progress.teams_terminal ?? 0}/
              {state.progress.teams_total ?? state.teams.length}
            </p>
          </div>
        </div>

        {question && items.length > 0 && (
          <div className="mt-5 space-y-2">
            {items.map((item) => (
              <div
                key={item.round_question_id || item.sequence}
                className="rounded-xl border border-line bg-surface p-4"
              >
                <p className="text-[10px] uppercase tracking-wider text-ink-400">
                  {items.length > 1 ? `Soal #${item.sequence} tim Anda` : "Soal tim Anda"} ·{" "}
                  {TYPE_LABEL[item.type]}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-800">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-3">
        {review.teams.map((team) => {
          const isMe = team.team_id === state.me?.team_id;
          const teamItems =
            team.items && team.items.length > 0
              ? team.items
              : team.question || team.answer
                ? [
                    {
                      sequence: 1,
                      round_question_id: "1",
                      question: team.question,
                      answer: team.answer,
                      key: team.key,
                    },
                  ]
                : [];
          const memberCount = Math.max(team.member_count ?? 1, 1);
          const fallbackScore = teamItems.reduce((sum, item) => {
            const answers =
              item.answers && item.answers.length > 0
                ? item.answers
                : item.answer
                  ? [item.answer]
                  : [];
            const itemScore = answers.reduce(
              (total, answer) => total + (answer.score ?? 0),
              0,
            );
            return sum + Math.round(itemScore / memberCount);
          }, 0);
          const totalScore = team.score ?? fallbackScore;
          const totalMax =
            team.max_points ??
            teamItems.reduce(
              (sum, item) => sum + (item.question?.max_points ?? 0),
              0,
            );

          return (
            <div
              key={team.team_id}
              className={cn(
                "card p-4 sm:p-5",
                isMe && "border-brand-300 bg-brand-50",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-ink-950">{team.team_name}</span>
                  {isMe && (
                    <span className="badge border-brand-200 bg-brand-50 text-brand-500">
                      tim kamu
                    </span>
                  )}
                  {team.level && (
                    <span className="text-xs text-ink-500">Level {team.level}</span>
                  )}
                  <span className="text-xs text-ink-400">
                    {team.member_count ?? 0} anggota
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <TeamRoundPill status={team.status} />
                  <span className="font-mono text-sm font-extrabold text-brand-600">
                    {totalScore}/{totalMax}
                  </span>
                </div>
              </div>

              <div className="mt-3 space-y-3">
                {teamItems.map((item) => {
                  const answers =
                    item.answers && item.answers.length > 0
                      ? item.answers
                      : item.answer
                        ? [
                            {
                              ...item.answer,
                              participant_id: "",
                              participant_name: "Anggota tim",
                            },
                          ]
                        : [];

                  return (
                    <div key={item.round_question_id} className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-ink-600">
                        <span>
                          {teamItems.length > 1 ? `Soal #${item.sequence} · ` : ""}
                          {item.question?.text ?? "Soal tim"}
                        </span>
                        <span className="font-mono text-brand-600">
                          {item.question?.max_points ?? 0} poin
                        </span>
                      </div>

                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                        <p className="text-[10px] uppercase tracking-wider text-emerald-600">
                          Kunci & pembahasan
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-ink-800">
                          {formatKey(item.question?.type, item.key?.answer_data)}
                        </p>
                        {item.key?.explanation && (
                          <p className="mt-2 text-xs leading-relaxed text-ink-500">
                            {item.key.explanation}
                          </p>
                        )}
                        {item.key?.source_reference && (
                          <p className="mt-1 text-[11px] text-ink-400">
                            Sumber: {item.key.source_reference}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        {answers.map((answer) => (
                          <div
                            key={answer.id}
                            className="rounded-xl border border-line bg-surface p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-ink-800">
                                {answer.participant_name}
                              </span>
                              <span className="font-mono text-xs font-semibold text-brand-600">
                                {answer.score ?? 0}/{answer.max_points}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-800">
                              {formatAnswer(item.question?.type, answer.data) ?? (
                                <span className="text-ink-400">Tidak ada jawaban.</span>
                              )}
                            </p>
                            {answer.feedback && (
                              <p className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-xs text-ink-600">
                                Catatan moderator: {answer.feedback}
                              </p>
                            )}
                          </div>
                        ))}
                        {answers.length === 0 && (
                          <p className="rounded-xl border border-line bg-surface px-3 py-4 text-center text-xs text-ink-400">
                            Tidak ada jawaban anggota (timeout).
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="card p-5">
        <h2 className="section-title">Leaderboard sementara</h2>
        <div className="mt-3">
          <Leaderboard rows={review.leaderboard} highlightTeamId={state.me?.team_id} />
        </div>
      </div>
    </div>
  );
}

function WaitingForRound({ state }: { state: RoomState }) {
  return (
    <div className="card p-8 text-center">
      <AlarmClock className="mx-auto h-10 w-10 text-brand-500" />
      <h1 className="mt-3 text-xl font-bold text-ink-950">
        Menunggu ronde berikutnya
      </h1>
      <p className="mt-2 text-sm text-ink-500">
        Moderator akan memulai ronde baru. Leaderboard tetap diperbarui.
      </p>
      <div className="mx-auto mt-6 max-w-md">
        <Leaderboard rows={state.leaderboard} highlightTeamId={state.me?.team_id} />
      </div>
    </div>
  );
}

function FinishedRoom({ state }: { state: RoomState }) {
  return (
    <div className="space-y-5">
      <div className="card p-6 text-center sm:p-10">
        <span className="badge border-brand-200 bg-brand-50 text-brand-500">
          <Trophy className="h-3.5 w-3.5" /> Permainan selesai
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink-950 sm:text-4xl">
          Juara SOSMIN
        </h1>
        <p className="mt-2 text-sm text-ink-500">
          Terima kasih sudah bertanding di {state.room.name}.
        </p>
        <div className="mt-7">
          <Podium rows={state.leaderboard} />
        </div>
      </div>

      <div className="card p-5">
        <h2 className="section-title">Klasemen akhir</h2>
        <div className="mt-3">
          <Leaderboard rows={state.leaderboard} highlightTeamId={state.me?.team_id} />
        </div>
      </div>

      <div className="flex justify-center">
        <Link href="/join" className="btn-secondary">
          <Users className="h-4 w-4" /> Gabung room lain
        </Link>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-3 text-center">
      <p className="font-mono text-lg font-extrabold text-ink-950">{value}</p>
      <p className="mt-0.5 text-[10px] uppercase tracking-wider text-ink-400">
        {label}
      </p>
    </div>
  );
}

function formatAnswer(
  type: string | undefined,
  data: Record<string, unknown> | null | undefined,
) {
  if (!data) return null;
  if (type === "multiple_choice") return `Pilihan ${String(data.option_label ?? "-")}`;
  if (type === "true_false") return data.value === true ? "Benar" : "Salah";
  if (typeof data.text === "string" && data.text.trim()) return data.text;
  return null;
}

function formatKey(
  type: string | undefined,
  data: Record<string, unknown> | null | undefined,
) {
  if (!data) return "Kunci tidak tersedia.";
  if (type === "multiple_choice") return `Jawaban benar: ${String(data.option_label ?? "-")}`;
  if (type === "true_false") return data.value === true ? "Jawaban benar: Benar" : "Jawaban benar: Salah";
  if (typeof data.sample_answer === "string") return data.sample_answer;
  return "Lihat rubrik penilaian moderator.";
}
