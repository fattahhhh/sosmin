"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Crown,
  Gauge,
  Loader2,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Square,
  Timer,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Countdown } from "@/components/countdown";
import { Leaderboard } from "@/components/leaderboard";
import { RoomStatusPill, RoundStatusPill, TeamRoundPill } from "@/components/status-pill";
import { createClient } from "@/lib/supabase/client";
import { readError } from "@/lib/errors";
import type {
  ReviewAnswer,
  ReviewPayload,
  RoomState,
  TeamSummary,
} from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

type Availability = {
  ok: boolean;
  levels: { level: number; ok: boolean; matched?: number; error?: string }[];
};

function itemAnswers(item: {
  answers?: ReviewAnswer[];
  answer?:
    | {
        id: string;
        data: Record<string, unknown>;
        score: number | null;
        max_points: number;
        grading_status: ReviewAnswer["grading_status"];
        is_correct: boolean | null;
        feedback: string | null;
        participant_id?: string;
        participant_name?: string;
      }
    | null;
}): ReviewAnswer[] {
  if (item.answers && item.answers.length > 0) return item.answers;
  if (item.answer) {
    return [
      {
        ...item.answer,
        participant_id: item.answer.participant_id ?? "",
        participant_name: item.answer.participant_name ?? "Anggota tim",
      },
    ];
  }
  return [];
}

export function RoomConsole({
  initial,
  staffName,
}: {
  initial: RoomState;
  staffName: string;
}) {
  const [state, setState] = useState<RoomState>(initial);
  const [review, setReview] = useState<ReviewPayload | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [assign, setAssign] = useState<Record<string, string>>({});
  const [scores, setScores] = useState<
    Record<string, { score: string; feedback: string }>
  >({});
  const [forceStart, setForceStart] = useState(false);
  const [copied, setCopied] = useState(false);

  const roomId = state.room.id;
  const round = state.round;
  const roundId = round?.id ?? null;
  const roundStatus = round?.status ?? null;
  const serverTime = state.server_time;
  const hasReviewedTeams = state.teams.some((team) => team.review_opened);
  const canLoadReview =
    roundStatus === "review" || roundStatus === "finished" || hasReviewedTeams;

  const refresh = useCallback(async () => {
    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc("get_room_state", {
      p_room_code: state.room.code,
    });
    if (rpcError) {
      setError(readError(rpcError));
      return;
    }
    setState(data as RoomState);
  }, [state.room.code]);

  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`staff-room-${roomId}`)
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

  useEffect(() => {
    if (!roundId || !canLoadReview) {
      setReview(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc("get_review_round", {
        p_round_id: roundId,
      });
      if (!cancelled && !rpcError) setReview(data as ReviewPayload);
    })();
    return () => {
      cancelled = true;
    };
  }, [roundId, canLoadReview, serverTime]);

  useEffect(() => {
    if (!review) return;
    setScores((prev) => {
      const next = { ...prev };
      for (const team of review.teams) {
        const items =
          team.items && team.items.length > 0
            ? team.items
            : team.answer
              ? [{ answer: team.answer }]
              : [];
        for (const item of items) {
          for (const answer of itemAnswers(item)) {
            if (!next[answer.id]) {
              next[answer.id] = {
                score: answer.score !== null ? String(answer.score) : "",
                feedback: answer.feedback ?? "",
              };
            }
          }
        }
      }
      return next;
    });
  }, [review]);

  async function run(
    key: string,
    rpc: string,
    args: Record<string, unknown>,
    successMessage?: string,
  ) {
    setBusy(key);
    setError(null);
    setNotice(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc(rpc, args);
    setBusy(null);
    if (rpcError) {
      setError(readError(rpcError));
      return false;
    }
    if (successMessage) setNotice(successMessage);
    await refresh();
    return true;
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(state.room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Gagal menyalin kode. Salin manual: " + state.room.code);
    }
  }

  async function checkAvailability() {
    setBusy("availability");
    setError(null);
    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc(
      "check_question_availability",
      { p_room_id: roomId },
    );
    setBusy(null);
    if (rpcError) {
      setError(readError(rpcError));
      return;
    }
    setAvailability(data as Availability);
  }

  async function createTeam(event: React.FormEvent) {
    event.preventDefault();
    if (!teamName.trim()) return;
    const ok = await run(
      "create-team",
      "create_team",
      { p_room_id: roomId, p_name: teamName.trim() },
      `Tim ${teamName.trim()} dibuat.`,
    );
    if (ok) setTeamName("");
  }

  async function grade(answerId: string, maxPoints: number) {
    const entry = scores[answerId];
    if (!entry) return;
    const value = Number(entry.score);
    if (!Number.isFinite(value) || value < 0 || value > maxPoints) {
      setError(`Nilai harus antara 0 dan ${maxPoints}.`);
      return;
    }
    const ok = await run(
      `grade-${answerId}`,
      "grade_answer",
      {
        p_answer_id: answerId,
        p_score: value,
        p_feedback: entry.feedback.trim() || null,
      },
      "Nilai disimpan dan leaderboard diperbarui.",
    );
    if (ok) {
      const supabase = createClient();
      if (roundId) {
        const { data } = await supabase.rpc("get_review_round", {
          p_round_id: roundId,
        });
        if (data) setReview(data as ReviewPayload);
      }
    }
  }

  const pendingGrading =
    review?.teams.reduce((count, team) => {
      const items =
        team.items && team.items.length > 0
          ? team.items
          : team.answer
            ? [{ answer: team.answer }]
            : [];
      return (
        count +
        items
          .flatMap((item) => itemAnswers(item))
          .filter((answer) => answer.grading_status === "pending").length
      );
    }, 0) ?? 0;

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <RoomStatusPill status={state.room.status} />
              {round && <RoundStatusPill status={round.status} />}
              <button
                type="button"
                onClick={() => void copyCode()}
                className="badge border-line-strong bg-surface font-mono text-ink-800 hover:border-brand-300"
                title="Salin kode room"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                {state.room.code}
              </button>
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-950 sm:text-3xl">
              {state.room.name}
            </h1>
            <p className="mt-1 text-sm text-ink-500">
              Ronde {state.room.current_round_number} · {state.teams.length}/
              {state.room.max_teams} tim · moderator {staffName}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            {round && (
              <div className="rounded-xl border border-line bg-surface px-4 py-2 text-right">
                <p className="text-[10px] uppercase tracking-wider text-ink-400">
                  {round.status === "answering" ? "Sisa waktu" : "Timer"}
                </p>
                <Countdown
                  endsAt={round.ends_at}
                  serverTime={serverTime}
                  paused={Boolean(round.paused_at) || state.room.status === "paused"}
                  compact
                />
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {state.room.status === "active" && (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() =>
                    void run("pause", "pause_room", { p_room_id: roomId }, "Room dijeda.")
                  }
                  disabled={busy !== null}
                >
                  <Pause className="h-3.5 w-3.5" /> Jeda
                </button>
              )}
              {state.room.status === "paused" && (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() =>
                    void run("resume", "resume_room", { p_room_id: roomId }, "Room dilanjutkan.")
                  }
                  disabled={busy !== null}
                >
                  <Play className="h-3.5 w-3.5" /> Lanjut
                </button>
              )}
              {state.room.status !== "finished" && (
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  onClick={() => {
                    if (window.confirm("Akhiri room ini? Tindakan ini final.")) {
                      void run("finish-room", "finish_room", { p_room_id: roomId }, "Room diakhiri.");
                    }
                  }}
                  disabled={busy !== null}
                >
                  <Square className="h-3.5 w-3.5" /> Akhiri room
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-4">
          <RoundControl
            state={state}
            busy={busy}
            forceStart={forceStart}
            onForceStart={setForceStart}
            onStartRound={() =>
              void run("start-round", "start_round", { p_room_id: roomId }, "Ronde baru dimulai.")
            }
            onStartAnswering={() => {
              if (!roundId) return;
              if (
                forceStart &&
                !window.confirm(
                  "Mulai paksa? Tim yang belum memilih level akan ditandai dilewati.",
                )
              ) {
                return;
              }
              void run(
                "start-answering",
                "start_answering",
                { p_round_id: roundId, p_force: forceStart },
                "Pengerjaan dibuka. Timer berjalan.",
              );
            }}
            onOpenReview={() => {
              if (
                window.confirm(
                  "Buka pembahasan sekarang? Tim yang belum selesai akan ditandai timeout.",
                )
              ) {
                void run("open-review", "open_review", { p_round_id: roundId }, "Pembahasan dibuka.");
              }
            }}
            onOpenTurn={() => {
              if (!roundId) return;
              void run(
                "open-turn",
                "open_turn",
                { p_round_id: roundId },
                "Giliran tim dibuka. Timer berjalan.",
              );
            }}
            onSkipTurn={() => {
              if (!roundId) return;
              if (
                window.confirm(
                  "Lewati giliran tim ini? Tim akan ditandai timeout tanpa jawaban.",
                )
              ) {
                void run("skip-turn", "skip_turn", { p_round_id: roundId }, "Giliran dilewati.");
              }
            }}
            onFinishRound={() => {
              if (!roundId) return;
              if (pendingGrading > 0) {
                setError(`Masih ada ${pendingGrading} jawaban yang belum dinilai.`);
                return;
              }
              void run("finish-round", "finish_round", { p_round_id: roundId }, "Ronde ditutup.");
            }}
            onCheckAvailability={() => void checkAvailability()}
            availability={availability}
          />

          {state.room.status === "waiting" && (
            <RoomSettings
              state={state}
              busy={busy}
              onSave={(name, maxTeams, duration, questionsPerRound) =>
                void run(
                  "settings",
                  "update_room",
                  {
                    p_room_id: roomId,
                    p_name: name,
                    p_max_teams: maxTeams,
                    p_duration: duration,
                    p_questions_per_round: questionsPerRound,
                  },
                  "Pengaturan room diperbarui.",
                )
              }
            />
          )}

          {(roundStatus === "review" || hasReviewedTeams) && (
            <GradingPanel
              review={review}
              scores={scores}
              busy={busy}
              pending={pendingGrading}
              partial={roundStatus !== "review"}
              onChange={(id, field, value) =>
                setScores((prev) => ({
                  ...prev,
                  [id]: {
                    score: field === "score" ? value : (prev[id]?.score ?? ""),
                    feedback:
                      field === "feedback" ? value : (prev[id]?.feedback ?? ""),
                  },
                }))
              }
              onGrade={(answerId, max) => void grade(answerId, max)}
            />
          )}

          <TeamsPanel
            state={state}
            busy={busy}
            teamName={teamName}
            onTeamName={setTeamName}
            onCreateTeam={createTeam}
            assign={assign}
            onAssign={(participantId, teamId) =>
              setAssign((prev) => ({ ...prev, [participantId]: teamId }))
            }
            onAssignSubmit={(participantId) =>
              void run(
                `assign-${participantId}`,
                "assign_team",
                {
                  p_room_id: roomId,
                  p_participant_id: participantId,
                  p_team_id: assign[participantId],
                },
                "Peserta ditambahkan ke tim.",
              )
            }
            onRemoveMember={(teamId, participantId) =>
              void run(
                `remove-${participantId}`,
                "remove_team_member",
                { p_team_id: teamId, p_participant_id: participantId },
                "Anggota dikeluarkan dari tim.",
              )
            }
            onSetRepresentative={(teamId, participantId) =>
              void run(
                `rep-${participantId}`,
                "set_representative",
                { p_team_id: teamId, p_participant_id: participantId },
                "Perwakilan tim diperbarui.",
              )
            }
            onOpenTeamReview={(teamRoundId) => {
              if (!roundId) return;
              if (
                window.confirm(
                  "Buka pembahasan untuk tim ini? Tim lain tetap bermain dan bisa melanjutkan gilirannya.",
                )
              ) {
                void run(
                  `open-team-review-${teamRoundId}`,
                  "open_review",
                  { p_round_id: roundId, p_team_round_id: teamRoundId },
                  "Pembahasan tim dibuka.",
                );
              }
            }}
            onDeleteTeam={(teamId) => {
              if (window.confirm("Hapus tim ini? Tim harus kosong.")) {
                void run("delete-team", "delete_team", { p_team_id: teamId }, "Tim dihapus.");
              }
            }}
          />
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="section-title flex items-center gap-2">
                <Trophy className="h-4 w-4 text-brand-500" /> Leaderboard
              </h2>
              <button
                type="button"
                onClick={() => void refresh()}
                className="btn-ghost btn-sm"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-3">
              <Leaderboard rows={state.leaderboard} />
            </div>
          </div>

          <div className="card p-5">
            <h2 className="section-title flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-600" /> Ringkasan
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <Row label="Peserta" value={String(
                state.teams.reduce((total, team) => total + team.members, 0) +
                  (state.unassigned?.length ?? 0),
              )} />
              <Row label="Belum masuk tim" value={String(state.unassigned?.length ?? 0)} />
              <Row
                label="Tim selesai"
                value={`${state.progress.teams_terminal ?? 0}/${state.progress.teams_total ?? state.teams.length}`}
              />
              <Row label="Soal / ronde" value={String(state.room.questions_per_round ?? 1)} />
              <Row label="Durasi" value={`${state.room.duration_seconds} detik`} />
              <Row label="Kode room" value={state.room.code} mono />
            </dl>
            <div className="mt-4 rounded-xl border border-line bg-surface p-3">
              <p className="text-[10px] uppercase tracking-wider text-ink-400">
                Link peserta
              </p>
              <p className="mt-1 break-all text-xs text-ink-600">
                /join?code={state.room.code}
              </p>
              <Link
                href={`/join?code=${state.room.code}`}
                target="_blank"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-500 hover:underline"
              >
                Buka halaman gabung <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
      <dt className="text-ink-500">{label}</dt>
      <dd className={cn("font-semibold text-ink-950", mono && "font-mono")}>{value}</dd>
    </div>
  );
}

function RoomSettings({
  state,
  busy,
  onSave,
}: {
  state: RoomState;
  busy: string | null;
  onSave: (
    name: string,
    maxTeams: number,
    duration: number,
    questionsPerRound: number,
  ) => void;
}) {
  const [name, setName] = useState(state.room.name);
  const [maxTeams, setMaxTeams] = useState(state.room.max_teams);
  const [duration, setDuration] = useState(state.room.duration_seconds);
  const [questionsPerRound, setQuestionsPerRound] = useState(
    state.room.questions_per_round ?? 1,
  );

  useEffect(() => {
    setName(state.room.name);
    setMaxTeams(state.room.max_teams);
    setDuration(state.room.duration_seconds);
    setQuestionsPerRound(state.room.questions_per_round ?? 1);
  }, [
    state.room.name,
    state.room.max_teams,
    state.room.duration_seconds,
    state.room.questions_per_round,
  ]);

  const teamCount = state.teams.length;

  return (
    <form
      className="card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(
          name.trim(),
          Number(maxTeams),
          Number(duration),
          Number(questionsPerRound),
        );
      }}
    >
      <h2 className="section-title flex items-center gap-2">
        <Settings2 className="h-4 w-4 text-sky-700" /> Pengaturan room
      </h2>
      <p className="mt-1 text-xs text-ink-500">
        Masih dapat diubah selama room menunggu. Jumlah tim tidak boleh kurang
        dari tim yang sudah dibuat.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1.3fr_0.5fr_0.5fr_0.6fr_auto]">
        <div>
          <label htmlFor="room_name" className="label">
            Nama room
          </label>
          <input
            id="room_name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            minLength={3}
            maxLength={120}
            className="input py-2 text-sm"
            required
          />
        </div>
        <div>
          <label htmlFor="room_max_teams" className="label">
            Maks tim
          </label>
          <input
            id="room_max_teams"
            type="number"
            min={Math.max(2, teamCount)}
            max={20}
            value={maxTeams}
            onChange={(event) => setMaxTeams(Number(event.target.value))}
            className="input py-2 text-sm"
            required
          />
        </div>
        <div>
          <label htmlFor="room_questions_per_round" className="label">
            Soal / ronde
          </label>
          <input
            id="room_questions_per_round"
            type="number"
            min={1}
            max={20}
            value={questionsPerRound}
            onChange={(event) => setQuestionsPerRound(Number(event.target.value))}
            className="input py-2 text-sm"
            required
          />
        </div>
        <div>
          <label htmlFor="room_duration" className="label">
            Durasi (detik)
          </label>
          <input
            id="room_duration"
            type="number"
            min={10}
            max={10800}
            value={duration}
            onChange={(event) => setDuration(Number(event.target.value))}
            className="input py-2 text-sm"
            required
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="btn-secondary h-[38px] w-full"
            disabled={busy !== null}
          >
            {busy === "settings" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Simpan
          </button>
        </div>
      </div>
    </form>
  );
}

function RoundControl({
  state,
  busy,
  forceStart,
  onForceStart,
  onStartRound,
  onStartAnswering,
  onOpenReview,
  onOpenTurn,
  onSkipTurn,
  onFinishRound,
  onCheckAvailability,
  availability,
}: {
  state: RoomState;
  busy: string | null;
  forceStart: boolean;
  onForceStart: (value: boolean) => void;
  onStartRound: () => void;
  onStartAnswering: () => void;
  onOpenReview: () => void;
  onOpenTurn: () => void;
  onSkipTurn: () => void;
  onFinishRound: () => void;
  onCheckAvailability: () => void;
  availability: Availability | null;
}) {
  const round = state.round;
  const total = state.progress.teams_total ?? 0;
  const done = state.progress.teams_terminal ?? 0;
  const picked = state.teams.filter((team) => team.selected_level).length;
  const activeName = round?.active_team_name ?? null;
  const pendingTurns = state.teams.filter(
    (team) =>
      team.turn_order != null && team.team_round_status === "selecting",
  ).length;
  const turnTotal = round?.turn_total ?? state.progress.turns_total ?? 0;
  const turnsDone = state.progress.turns_done ?? 0;
  const unassigned = state.unassigned?.length ?? 0;
  const teamsWithMembers = state.teams.filter((team) => team.members > 0).length;
  const canStartRound =
    state.teams.length > 0 && teamsWithMembers > 0 && unassigned === 0;
  const startIssues: string[] = [];
  if (state.teams.length === 0) {
    startIssues.push("Room belum memiliki tim.");
  } else {
    if (teamsWithMembers === 0) {
      startIssues.push("Belum ada tim yang memiliki anggota.");
    }
    if (unassigned > 0) {
      startIssues.push(
        `${unassigned} peserta belum masuk tim. Tempatkan mereka di panel “Tim & peserta”.`,
      );
    }
  }
  const showStartIssues =
    !canStartRound && (!round || round.status === "finished") && state.room.status !== "finished";

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title flex items-center gap-2">
            <Gauge className="h-4 w-4 text-brand-500" /> Kontrol ronde
          </h2>
          <p className="mt-1 text-xs text-ink-500">
            {round
              ? `Ronde ${round.number} · ${round.status}`
              : "Belum ada ronde aktif"}
          </p>
        </div>
        {round && <RoundStatusPill status={round.status} />}
      </div>

      {round && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] text-ink-500">
            <span>
              {round.status === "answering" ? "Giliran selesai" : "Tim terminal"}
            </span>
            <span className="font-mono">
              {round.status === "answering" ? `${turnsDone}/${turnTotal}` : `${done}/${total}`}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-brand-500 transition-all"
              style={{
                width: `${
                  round.status === "answering"
                    ? turnTotal
                      ? Math.min(100, (turnsDone / turnTotal) * 100)
                      : 0
                    : total
                      ? Math.min(100, (done / total) * 100)
                      : 0
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {round?.status === "answering" && (
        <div
          className={cn(
            "mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3",
            activeName ? "border-brand-200 bg-brand-50" : "border-line bg-surface",
          )}
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
              Giliran aktif
            </p>
            <p className="mt-0.5 text-sm font-bold text-ink-950">
              {activeName ??
                (pendingTurns > 0
                  ? "Belum ada tim — buka giliran berikutnya"
                  : "Semua tim sudah mendapat giliran")}
            </p>
            {pendingTurns > 0 && (
              <p className="mt-0.5 text-[11px] text-ink-500">
                {pendingTurns} tim masih menunggu giliran
              </p>
            )}
          </div>
          {activeName && round.ends_at && (
            <Countdown
              endsAt={round.ends_at}
              serverTime={state.server_time}
              paused={state.room.status === "paused" || Boolean(round.paused_at)}
              compact
            />
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {!round && state.room.status !== "finished" && (
          <button
            type="button"
            className="btn-primary"
            onClick={onStartRound}
            disabled={busy !== null || !canStartRound}
            title={canStartRound ? undefined : startIssues.join(" ")}
          >
            <Play className="h-4 w-4" /> Mulai ronde
          </button>
        )}

        {round?.status === "selecting" && (
          <>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink-600">
              <input
                type="checkbox"
                checked={forceStart}
                onChange={(event) => onForceStart(event.target.checked)}
                className="h-3.5 w-3.5 accent-brand-500"
              />
              Paksa mulai (tim tanpa level dilewati)
            </label>
            <button
              type="button"
              className="btn-primary"
              onClick={onStartAnswering}
              disabled={busy !== null}
            >
              {busy === "start-answering" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Timer className="h-4 w-4" />
              )}
              Buka pengerjaan
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={onCheckAvailability}
              disabled={busy !== null}
            >
              {busy === "availability" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              Cek ketersediaan soal
            </button>
            <span className="flex items-center px-2 text-xs text-ink-400">
              {picked}/{state.teams.length} tim memilih level
            </span>
          </>
        )}

        {round?.status === "answering" && (
          <>
            {activeName ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={onSkipTurn}
                disabled={busy !== null}
              >
                {busy === "skip-turn" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <SkipForward className="h-4 w-4" />
                )}
                Lewati giliran
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary"
                onClick={onOpenTurn}
                disabled={busy !== null || pendingTurns === 0}
              >
                {busy === "open-turn" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Buka giliran berikutnya
              </button>
            )}
            <button
              type="button"
              className="btn-ghost"
              onClick={onOpenReview}
              disabled={busy !== null}
            >
              <ClipboardCheck className="h-4 w-4" /> Buka pembahasan
            </button>
          </>
        )}

        {round?.status === "review" && (
          <button
            type="button"
            className="btn-primary"
            onClick={onFinishRound}
            disabled={busy !== null}
          >
            <CheckCircle2 className="h-4 w-4" /> Tutup ronde
          </button>
        )}

        {round?.status === "finished" && state.room.status !== "finished" && (
          <button
            type="button"
            className="btn-primary"
            onClick={onStartRound}
            disabled={busy !== null || !canStartRound}
            title={canStartRound ? undefined : startIssues.join(" ")}
          >
            <Plus className="h-4 w-4" /> Mulai ronde berikutnya
          </button>
        )}
      </div>

      {showStartIssues && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong className="font-bold">Ronde belum bisa dimulai.</strong>{" "}
            {startIssues.join(" ")}
          </span>
        </div>
      )}

      {availability && (
        <div className="mt-4 rounded-xl border border-line bg-surface p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-400">
            Ketersediaan soal per level
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {availability.levels.map((level) => (
              <div
                key={level.level}
                className={cn(
                  "rounded-lg border px-2.5 py-2 text-center text-xs",
                  level.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-rose-200 bg-rose-50 text-rose-700",
                )}
              >
                <p className="font-bold">Level {level.level}</p>
                <p className="mt-0.5 text-[10px]">
                  {level.ok ? `${level.matched} tim cocok` : "Kurang soal"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function GradingPanel({
  review,
  scores,
  busy,
  pending,
  partial,
  onChange,
  onGrade,
}: {
  review: ReviewPayload | null;
  scores: Record<string, { score: string; feedback: string }>;
  busy: string | null;
  pending: number;
  partial: boolean;
  onChange: (answerId: string, field: "score" | "feedback", value: string) => void;
  onGrade: (answerId: string, max: number) => void;
}) {
  if (!review) {
    return (
      <div className="card grid place-items-center p-10">
        <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
      </div>
    );
  }

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-amber-700" /> Penilaian & pembahasan
        </h2>
        <span
          className={cn(
            "badge",
            pending > 0
              ? "border-amber-200 bg-amber-50 text-amber-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700",
          )}
        >
          {pending > 0 ? `${pending} perlu dinilai` : "Semua dinilai"}
        </span>
      </div>

      {partial && (
        <p className="mt-1 text-xs leading-relaxed text-ink-500">
          Pembahasan per tim. Tim yang belum dibuka tetap bermain dan baru bisa
          dinilai setelah pembahasannya dibuka.
        </p>
      )}

      <div className="mt-4 space-y-3">
        {review.teams.map((team) => {
          const items =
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
          const fallbackScore = items.reduce((sum, item) => {
            const answers = itemAnswers(item);
            const itemScore = answers.reduce(
              (total, answer) => total + (answer.score ?? 0),
              0,
            );
            return sum + Math.round(itemScore / memberCount);
          }, 0);
          const totalScore = team.score ?? fallbackScore;
          const totalMax =
            team.max_points ??
            items.reduce(
              (sum, item) => sum + (item.question?.max_points ?? 0),
              0,
            );

          return (
            <div key={team.team_id} className="rounded-xl border border-line bg-surface p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-ink-950">{team.team_name}</span>
                  {team.level && (
                    <span className="text-xs text-ink-500">Level {team.level}</span>
                  )}
                  <span className="text-xs text-ink-400">
                    {team.member_count ?? 0} anggota
                  </span>
                  <TeamRoundPill status={team.status} />
                </div>
                <span className="text-xs text-ink-500">
                  Rata-rata tim {totalScore}/{totalMax}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="mt-2 text-xs text-ink-400">
                  Tidak ada jawaban (timeout). Skor 0 otomatis.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {items.map((item) => {
                    const qType = item.question?.type;
                    const keyData = item.key?.answer_data;
                    const keyValue = !keyData
                      ? "—"
                      : qType === "multiple_choice"
                        ? String(keyData.option_label ?? "-")
                        : qType === "true_false"
                          ? keyData.value === true
                            ? "Benar"
                            : "Salah"
                          : typeof keyData.sample_answer === "string"
                            ? keyData.sample_answer
                            : "Lihat rubrik";
                    const answers = itemAnswers(item);

                    return (
                      <div
                        key={item.round_question_id}
                        className="rounded-lg border border-line bg-white p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-ink-600">
                          <span>
                            {items.length > 1 ? `Soal #${item.sequence} · ` : ""}
                            {item.question?.text ?? "Soal tim"}
                          </span>
                          <span>{item.question?.max_points ?? 0} poin</span>
                        </div>
                        <p className="mt-1 text-[10px] text-ink-400">
                          Kunci: {keyValue}
                        </p>

                        <div className="mt-2 space-y-2">
                          {answers.map((answer) => (
                            <div
                              key={answer.id}
                              className="rounded-lg border border-line bg-surface p-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-ink-800">
                                  {answer.participant_name}
                                </span>
                                <span className="font-mono text-[11px] text-brand-600">
                                  {answer.score ?? 0}/{answer.max_points}
                                </span>
                              </div>
                              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-800">
                                {answerText(qType, answer.data) ?? "—"}
                              </p>
                              <div className="mt-2 flex flex-wrap items-end gap-2">
                                <div className="w-24">
                                  <label className="label text-[10px]">Nilai</label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={answer.max_points}
                                    value={scores[answer.id]?.score ?? ""}
                                    onChange={(event) =>
                                      onChange(answer.id, "score", event.target.value)
                                    }
                                    className="input py-1.5 text-sm"
                                  />
                                </div>
                                <div className="min-w-[140px] flex-1">
                                  <label className="label text-[10px]">Catatan</label>
                                  <input
                                    value={scores[answer.id]?.feedback ?? ""}
                                    onChange={(event) =>
                                      onChange(answer.id, "feedback", event.target.value)
                                    }
                                    className="input py-1.5 text-sm"
                                    placeholder="Opsional"
                                  />
                                </div>
                                <button
                                  type="button"
                                  className="btn-primary btn-sm h-[34px]"
                                  onClick={() => onGrade(answer.id, answer.max_points)}
                                  disabled={busy !== null}
                                >
                                  {busy === `grade-${answer.id}` ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Send className="h-3.5 w-3.5" />
                                  )}
                                  Simpan
                                </button>
                              </div>
                            </div>
                          ))}
                          {answers.length === 0 && (
                            <p className="text-xs text-ink-400">
                              Tidak ada jawaban anggota (timeout). Skor 0 otomatis.
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function answerText(
  type: string | undefined,
  data: Record<string, unknown> | null | undefined,
) {
  if (!data) return null;
  if (type === "multiple_choice") return `Pilihan ${String(data.option_label ?? "-")}`;
  if (type === "true_false") return data.value === true ? "Benar" : "Salah";
  if (typeof data.text === "string" && data.text.trim()) return data.text;
  return JSON.stringify(data);
}

function TeamsPanel({
  state,
  busy,
  teamName,
  onTeamName,
  onCreateTeam,
  assign,
  onAssign,
  onAssignSubmit,
  onRemoveMember,
  onSetRepresentative,
  onOpenTeamReview,
  onDeleteTeam,
}: {
  state: RoomState;
  busy: string | null;
  teamName: string;
  onTeamName: (value: string) => void;
  onCreateTeam: (event: React.FormEvent) => void;
  assign: Record<string, string>;
  onAssign: (participantId: string, teamId: string) => void;
  onAssignSubmit: (participantId: string) => void;
  onRemoveMember: (teamId: string, participantId: string) => void;
  onSetRepresentative: (teamId: string, participantId: string) => void;
  onOpenTeamReview: (teamRoundId: string) => void;
  onDeleteTeam: (teamId: string) => void;
}) {
  const waiting = state.room.status === "waiting";
  const assignmentLocked =
    state.round?.status === "answering" || state.round?.status === "review";

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title flex items-center gap-2">
          <Users className="h-4 w-4 text-emerald-600" /> Tim & peserta
        </h2>
        <span className="text-xs text-ink-400">
          {state.teams.length}/{state.room.max_teams} tim
        </span>
      </div>

      {state.unassigned && state.unassigned.length > 0 && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700">
            Peserta belum masuk tim ({state.unassigned.length})
          </p>
          <div className="mt-2 space-y-2">
            {assignmentLocked && (
              <p className="rounded-lg bg-amber-100/70 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800">
                Penempatan peserta dikunci selama pengerjaan/pembahasan. Peserta
                akan bisa ditempatkan lagi setelah ronde ditutup.
              </p>
            )}
            {state.unassigned.map((participant) => (
              <div
                key={participant.participant_id}
                className="flex flex-wrap items-center gap-2"
              >
                <span className="min-w-0 flex-1 truncate text-sm text-ink-950">
                  {participant.display_name}
                </span>
                {!assignmentLocked && (
                  <>
                    <select
                      value={assign[participant.participant_id] ?? ""}
                      onChange={(event) =>
                        onAssign(participant.participant_id, event.target.value)
                      }
                      className="input w-auto min-w-[140px] py-1.5 text-xs"
                    >
                      <option value="">Pilih tim...</option>
                      {state.teams.map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={!assign[participant.participant_id] || busy !== null}
                      onClick={() => onAssignSubmit(participant.participant_id)}
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Tambah
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {waiting && (
        <form onSubmit={onCreateTeam} className="mt-4 flex gap-2">
          <input
            value={teamName}
            onChange={(event) => onTeamName(event.target.value)}
            placeholder="Nama tim baru"
            maxLength={80}
            className="input py-2 text-sm"
          />
          <button type="submit" className="btn-secondary shrink-0" disabled={busy !== null}>
            <Plus className="h-4 w-4" /> Tim
          </button>
        </form>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {state.teams.map((team) => (
          <TeamCard
            key={team.id}
            team={team}
            waiting={waiting}
            canOpenReview={state.round?.status === "answering"}
            busy={busy}
            onRemoveMember={onRemoveMember}
            onSetRepresentative={onSetRepresentative}
            onOpenTeamReview={onOpenTeamReview}
            onDeleteTeam={onDeleteTeam}
          />
        ))}
        {state.teams.length === 0 && (
          <p className="col-span-full rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-ink-400">
            Belum ada tim. Buat tim saat room masih menunggu.
          </p>
        )}
      </div>
    </div>
  );
}

function TeamCard({
  team,
  waiting,
  canOpenReview,
  busy,
  onRemoveMember,
  onSetRepresentative,
  onOpenTeamReview,
  onDeleteTeam,
}: {
  team: TeamSummary;
  waiting: boolean;
  canOpenReview: boolean;
  busy: string | null;
  onRemoveMember: (teamId: string, participantId: string) => void;
  onSetRepresentative: (teamId: string, participantId: string) => void;
  onOpenTeamReview: (teamRoundId: string) => void;
  onDeleteTeam: (teamId: string) => void;
}) {
  const teamFinished =
    team.team_round_status === "submitted" ||
    team.team_round_status === "timeout" ||
    team.team_round_status === "skipped";

  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-[11px] font-extrabold text-brand-500">
            {team.name.slice(0, 2).toUpperCase()}
          </span>
          <span className="truncate text-sm font-semibold text-ink-950">{team.name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {team.team_round_status && (
            <TeamRoundPill
              status={team.team_round_status}
              waiting={team.turn_order != null && !team.is_active_turn}
            />
          )}
          {waiting && (
            <button
              type="button"
              className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
              title="Hapus tim"
              disabled={busy !== null}
              onClick={() => onDeleteTeam(team.id)}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {team.selected_level && (
        <p className="mt-1.5 text-[11px] text-ink-500">
          Level terpilih: <strong className="text-brand-500">{team.selected_level}</strong>
        </p>
      )}

      {team.turn_order != null && (
        <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-500">
          <span>Giliran ke-{team.turn_order}</span>
          {team.is_active_turn && (
            <span className="badge border-brand-200 bg-brand-50 px-1.5 py-0.5 text-[9px] text-brand-500">
              sedang mengerjakan
            </span>
          )}
        </p>
      )}

      {team.team_round_id && teamFinished && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-[10px] text-ink-500">
            {team.submitted_members ?? 0}/{team.members} anggota mengirim
          </span>
          {team.review_opened ? (
            <span className="badge border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] text-amber-700">
              <ClipboardCheck className="h-2.5 w-2.5" /> pembahasan dibuka
            </span>
          ) : (
            canOpenReview && (
              <button
                type="button"
                className="text-[10px] font-semibold text-brand-500 hover:underline"
                onClick={() => onOpenTeamReview(team.team_round_id!)}
                disabled={busy !== null}
              >
                Buka pembahasan tim
              </button>
            )
          )}
        </div>
      )}

      <ul className="mt-2 space-y-1.5">
        {(team.members_list ?? []).map((member) => (
          <li
            key={member.participant_id}
            className="flex items-center gap-2 rounded-lg bg-surface px-2 py-1.5"
          >
            <span className="min-w-0 flex-1 truncate text-xs text-ink-800">
              {member.display_name}
            </span>
            {member.is_representative ? (
              <span className="badge border-brand-200 bg-brand-50 px-1.5 py-0.5 text-[9px] text-brand-500">
                <Crown className="h-2.5 w-2.5" /> perwakilan
              </span>
            ) : (
              <button
                type="button"
                className="text-[10px] font-semibold text-ink-500 hover:text-brand-500"
                onClick={() => onSetRepresentative(team.id, member.participant_id)}
                disabled={busy !== null}
              >
                jadikan perwakilan
              </button>
            )}
            {waiting && (
              <button
                type="button"
                className="text-ink-400 hover:text-rose-600"
                title="Keluarkan dari tim"
                onClick={() => onRemoveMember(team.id, member.participant_id)}
                disabled={busy !== null}
              >
                <UserMinus className="h-3.5 w-3.5" />
              </button>
            )}
          </li>
        ))}
        {(team.members_list ?? []).length === 0 && (
          <li className="px-2 py-1.5 text-[11px] text-ink-400">Tim masih kosong.</li>
        )}
      </ul>
    </div>
  );
}
