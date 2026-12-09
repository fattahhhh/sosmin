export type RoomStatus = "waiting" | "active" | "paused" | "finished";
export type RoundStatus = "selecting" | "answering" | "review" | "finished";
export type TeamRoundStatus =
  | "selecting"
  | "answering"
  | "submitted"
  | "timeout"
  | "skipped";
export type GradingStatus = "pending" | "auto_graded" | "manually_graded";
export type QuestionType =
  | "multiple_choice"
  | "true_false"
  | "essay"
  | "case_study";

export type QuestionOption = { label: string; text: string };

export type LeaderboardRow = {
  team_id: string;
  team_name: string;
  total_points: number;
  max_points: number;
  is_final: boolean;
};

export type TeamMember = {
  participant_id: string;
  display_name: string;
  is_representative: boolean;
};

export type TeamSummary = {
  id: string;
  name: string;
  members: number;
  members_list?: TeamMember[];
  team_round_id?: string | null;
  team_round_status?: TeamRoundStatus | null;
  selected_level?: number | null;
  turn_order?: number | null;
  is_active_turn?: boolean | null;
  submitted_members?: number;
  review_opened?: boolean;
};

export type RoomState = {
  server_time: string;
  room: {
    id: string;
    code: string;
    name: string;
    status: RoomStatus;
    max_teams: number;
    current_round_number: number;
    duration_seconds: number;
    questions_per_round?: number;
    expires_at: string;
  };
  me: {
    participant_id: string;
    display_name: string;
    team_id: string | null;
    team_name: string | null;
    is_representative: boolean;
  } | null;
  round: {
    id: string;
    number: number;
    status: RoundStatus;
    ends_at: string | null;
    paused_at: string | null;
    team_round_id: string | null;
    selected_level: number | null;
    team_round_status: TeamRoundStatus | null;
    has_question: boolean;
    has_submitted: boolean;
    team_submitted_members?: number;
    team_member_total?: number;
    team_all_submitted?: boolean;
    team_review_opened?: boolean;
    active_team_round_id?: string | null;
    active_team_id?: string | null;
    active_team_name?: string | null;
    is_my_turn?: boolean;
    turn_order?: number | null;
    turn_total?: number;
    turns_done?: number;
  } | null;
  teams: TeamSummary[];
  unassigned: { participant_id: string; display_name: string }[] | null;
  progress: {
    teams_total?: number;
    teams_terminal?: number;
    turns_total?: number;
    turns_done?: number;
  };
  leaderboard: LeaderboardRow[];
};

export type QuestionItemPayload = {
  round_question_id: string;
  sequence: number;
  id: string;
  text: string;
  type: QuestionType;
  difficulty_level: number;
  base_points: number;
  options: QuestionOption[];
};

export type QuestionPayload = {
  team_round_id: string;
  round_id: string;
  question: {
    id: string;
    text: string;
    type: QuestionType;
    difficulty_level: number;
    base_points: number;
    options: QuestionOption[];
  };
  questions?: QuestionItemPayload[];
  server_time: string;
  ends_at: string | null;
};

export type ReviewAnswer = {
  id: string;
  participant_id: string;
  participant_name: string;
  data: Record<string, unknown>;
  score: number | null;
  max_points: number;
  grading_status: GradingStatus;
  is_correct: boolean | null;
  feedback: string | null;
};

export type ReviewItem = {
  sequence: number;
  round_question_id: string;
  question: {
    id: string;
    text: string;
    type: QuestionType;
    max_points: number;
    options: QuestionOption[];
  } | null;
  answers?: ReviewAnswer[];
  answer: {
    id: string;
    data: Record<string, unknown>;
    score: number | null;
    max_points: number;
    grading_status: GradingStatus;
    is_correct: boolean | null;
    feedback: string | null;
  } | null;
  key: {
    answer_data: Record<string, unknown> | null;
    explanation: string | null;
    source_reference: string | null;
    rubric: unknown;
    grading_notes: string | null;
  } | null;
};

export type ReviewTeam = {
  team_id: string;
  team_name: string;
  level: number | null;
  status: TeamRoundStatus;
  member_count?: number;
  score?: number | null;
  max_points?: number | null;
  review_opened?: boolean;
  question: ReviewItem["question"];
  answer: ReviewItem["answer"];
  key: ReviewItem["key"];
  items?: ReviewItem[];
};

export type ReviewPayload = {
  round: {
    id: string;
    number: number;
    status: RoundStatus;
    room_id: string;
  };
  is_staff: boolean;
  teams: ReviewTeam[];
  leaderboard: LeaderboardRow[];
  server_time: string;
};

export type QuestionListItem = {
  id: string;
  question_text: string;
  question_type: QuestionType;
  difficulty_level: number;
  base_points: number;
  is_active: boolean;
  category_id: string;
  categories: { name: string } | null;
  question_options: { option_label: string; option_text: string; sort_order: number }[];
  question_answer_keys:
    | {
        answer_data: Record<string, unknown>;
        explanation: string | null;
        source_reference: string | null;
        rubric: unknown;
      }
    | {
        answer_data: Record<string, unknown>;
        explanation: string | null;
        source_reference: string | null;
        rubric: unknown;
      }[]
    | null;
};

export const LEVELS = [
  {
    level: 1,
    name: "Basic",
    points: 100,
    description: "Definisi dan pemahaman dasar administrasi",
    accent: "from-emerald-400 to-teal-500",
  },
  {
    level: 2,
    name: "Intermediate",
    points: 200,
    description: "Prosedur, alur kerja, dan penerapan SOP",
    accent: "from-sky-400 to-blue-500",
  },
  {
    level: 3,
    name: "Advanced",
    points: 300,
    description: "Analisis masalah dan pemecahan kendala",
    accent: "from-amber-400 to-orange-500",
  },
  {
    level: 4,
    name: "Expert",
    points: 500,
    description: "Studi kasus kompleks dan pengambilan keputusan",
    accent: "from-rose-400 to-fuchsia-500",
  },
] as const;

export const TYPE_LABEL: Record<QuestionType, string> = {
  multiple_choice: "Pilihan ganda",
  true_false: "Benar / salah",
  essay: "Esai",
  case_study: "Studi kasus",
};
