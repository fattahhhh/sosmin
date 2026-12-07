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
  Lock,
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
  type QuestionPayload,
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
  const [selected, setSelected] = useState<string | null>(null);
  const [essay, setEssay] = useState("");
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

  useEffect(() => {
    if (!teamRoundId) {
      setQuestion(null);
      return;
    }
    if (roundStatus !== "answering" && roundStatus !== "review" && roundStatus !== "finished") {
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
  }, [teamRoundId, roundStatus]);

  const roundId = state?.round?.id ?? null;
  const serverTime = state?.server_time ?? null;

  useEffect(() => {
    if (!roundId || (roundStatus !== "review" && roundStatus !== "finished")) {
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
  }, [roundId, roundStatus, serverTime]);

  useEffect(() => {
    setSelected(null);
    setEssay("");
  }, [teamRoundId]);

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
    if (!teamRoundId || !question) return;
    const type = question.question.type;

    let answerData: Record<string, unknown> | null = null;
    if (type === "multiple_choice") {
      if (!selected) {
        setError("Pilih salah satu opsi terlebih dahulu.");
        return;
      }
      answerData = { option_label: selected };
    } else if (type === "true_false") {
      if (!selected) {
        setError("Pilih Benar atau Salah.");
        return;
      }
      answerData = { value: selected === "true" };
    } else {
      if (essay.trim().length === 0) {
        setError("Jawaban tidak boleh kosong.");
        return;
      }
      answerData = { text: essay.trim() };
    }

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
    setNotice("Jawaban terkirim. Menunggu tim lain dan pembahasan.");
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
          busy={busy}
          selected={selected}
          essay={essay}
          onSelect={setSelected}
          onEssay={setEssay}
          onSubmit={() => void submitAnswer()}
        />
      ) : state.round?.status === "review" || state.round?.status === "finished" ? (
        <ReviewPanel
          state={state}
          review={review}
          question={question}
          roundEnded={state.round.status === "finished"}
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

  return (
    <div className="space-y-4">
      <div className="card p-6">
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
                onClick={() => onPick(level.level)}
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

        {selectedLevel && (
          <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            Tim Anda memilih level {selectedLevel}. Tunggu moderator menekan
            tombol mulai pengerjaan.
          </p>
        )}

        {!state.me?.is_representative && (
          <p className="mt-3 text-xs text-ink-400">
            Semua anggota tim boleh memilih level. Jawaban final hanya dapat
            dikirim oleh perwakilan.
          </p>
        )}
      </div>

      <Leaderboard rows={state.leaderboard} highlightTeamId={state.me?.team_id} />
    </div>
  );
}

function AnswerPanel({
  state,
  question,
  busy,
  selected,
  essay,
  onSelect,
  onEssay,
  onSubmit,
}: {
  state: RoomState;
  question: QuestionPayload | null;
  busy: string | null;
  selected: string | null;
  essay: string;
  onSelect: (value: string) => void;
  onEssay: (value: string) => void;
  onSubmit: () => void;
}) {
  const type = question?.question.type;
  const isRep = state.me?.is_representative ?? false;
  const paused = state.room.status === "paused" || Boolean(state.round?.paused_at);
  const submitted = state.round?.has_submitted ?? false;
  const skipped = state.round?.team_round_status === "skipped";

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

  if (!question) {
    return (
      <div className="card grid place-items-center p-14">
        <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
        <p className="mt-3 text-sm text-ink-500">Mengambil soal tim...</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5 py-4">
          <div className="flex items-center gap-2">
            <RoundStatusPill status="answering" />
            <span className="text-xs text-ink-500">
              Level {question.question.difficulty_level} ·{" "}
              {formatNumber(question.question.base_points)} poin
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
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-400">
            {TYPE_LABEL[question.question.type]}
          </p>
          <h1 className="mt-2 text-lg font-semibold leading-relaxed text-ink-950 sm:text-xl">
            {question.question.text}
          </h1>

          {submitted ? (
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-6 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-700" />
              <p className="mt-2 font-bold text-emerald-800">Jawaban sudah terkirim</p>
              <p className="mt-1 text-sm text-emerald-700/80">
                Tunggu tim lain. Moderator akan membuka pembahasan.
              </p>
            </div>
          ) : !isRep ? (
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center">
              <Lock className="mx-auto h-7 w-7 text-amber-700" />
              <p className="mt-2 font-bold text-amber-900">
                Hanya perwakilan yang dapat mengirim
              </p>
              <p className="mt-1 text-sm text-amber-800">
                Diskusikan jawaban dengan tim. Perwakilan Anda yang akan
                mengirim jawaban final.
              </p>
            </div>
          ) : (
            <div className="mt-6">
              {type === "multiple_choice" && (
                <div className="grid gap-2.5">
                  {question.question.options.map((option) => {
                    const active = selected === option.label;
                    return (
                      <button
                        key={option.label}
                        type="button"
                        onClick={() => onSelect(option.label)}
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

              {type === "true_false" && (
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { value: "true", label: "Benar", icon: Check },
                    { value: "false", label: "Salah", icon: XCircle },
                  ].map((option) => {
                    const active = selected === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => onSelect(option.value)}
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

              {(type === "essay" || type === "case_study") && (
                <div>
                  <label htmlFor="essay" className="label">
                    Jawaban tim
                  </label>
                  <textarea
                    id="essay"
                    value={essay}
                    onChange={(event) => onEssay(event.target.value)}
                    disabled={paused || busy === "submit"}
                    rows={8}
                    maxLength={type === "essay" ? 5000 : 10000}
                    placeholder="Tulis jawaban yang runtut: identifikasi masalah, langkah, dan justifikasi."
                    className="input resize-y leading-relaxed"
                  />
                  <p className="mt-1.5 text-right text-[11px] text-ink-400">
                    {essay.length}/{type === "essay" ? 5000 : 10000}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={onSubmit}
                disabled={paused || busy === "submit" || submitted}
                className="btn-primary mt-4 w-full py-3"
              >
                {busy === "submit" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Mengirim...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" /> Kirim jawaban final
                  </>
                )}
              </button>
              <p className="mt-2 text-center text-[11px] text-ink-400">
                Jawaban tidak dapat diubah setelah dikirim.
              </p>
            </div>
          )}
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
          <div className="mt-3 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-500">
            Selesai: {state.progress.teams_terminal ?? 0}/
            {state.progress.teams_total ?? state.teams.length}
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

function ReviewPanel({
  state,
  review,
  question,
  roundEnded,
}: {
  state: RoomState;
  review: ReviewPayload | null;
  question: QuestionPayload | null;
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

        {question && (
          <div className="mt-5 rounded-xl border border-line bg-surface p-4">
            <p className="text-[10px] uppercase tracking-wider text-ink-400">
              Soal tim Anda · {TYPE_LABEL[question.question.type]}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-800">
              {question.question.text}
            </p>
          </div>
        )}
      </div>

      <div className="grid gap-3">
        {review.teams.map((team) => {
          const isMe = team.team_id === state.me?.team_id;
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
                </div>
                <div className="flex items-center gap-2">
                  <TeamRoundPill status={team.status} />
                  <span className="font-mono text-sm font-extrabold text-brand-600">
                    {team.answer?.score ?? 0}/{team.answer?.max_points ?? 0}
                  </span>
                </div>
              </div>

              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <div className="rounded-xl border border-line bg-surface p-3">
                  <p className="text-[10px] uppercase tracking-wider text-ink-400">
                    Jawaban tim
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-800">
                    {formatAnswer(team.question?.type, team.answer?.data) ?? (
                      <span className="text-ink-400">Tidak ada jawaban (timeout).</span>
                    )}
                  </p>
                  {team.answer?.feedback && (
                    <p className="mt-2 rounded-lg bg-surface px-2.5 py-1.5 text-xs text-ink-600">
                      Catatan moderator: {team.answer.feedback}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-emerald-600">
                    Kunci & pembahasan
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-800">
                    {formatKey(team.question?.type, team.key?.answer_data)}
                  </p>
                  {team.key?.explanation && (
                    <p className="mt-2 text-xs leading-relaxed text-ink-500">
                      {team.key.explanation}
                    </p>
                  )}
                  {team.key?.source_reference && (
                    <p className="mt-1 text-[11px] text-ink-400">
                      Sumber: {team.key.source_reference}
                    </p>
                  )}
                </div>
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
