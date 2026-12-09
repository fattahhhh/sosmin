const MESSAGES: Record<string, string> = {
  AUTH_REQUIRED: "Sesi tidak ditemukan. Muat ulang halaman lalu coba lagi.",
  FORBIDDEN: "Anda tidak memiliki akses untuk aksi ini.",
  ROOM_NOT_FOUND: "Kode room tidak ditemukan atau sudah kedaluwarsa.",
  ROOM_NOT_WAITING: "Permainan sudah dimulai. Peserta baru tidak dapat bergabung.",
  ROOM_FULL: "Jumlah tim sudah mencapai batas room.",
  NAME_TAKEN: "Nama tampilan sudah dipakai di room ini. Gunakan nama lain.",
  NAME_INVALID: "Nama tampilan tidak valid.",
  CODE_GENERATION_FAILED: "Gagal membuat kode room. Coba lagi.",
  ROOM_NOT_ACTIVE: "Room belum aktif.",
  ROOM_PAUSED: "Permainan sedang dijeda oleh moderator.",
  ROUND_NOT_SELECTING: "Tahap pemilihan level sudah ditutup.",
  ROUND_NOT_ANSWERING: "Ronde ini tidak menerima jawaban.",
  ROUND_TIME_UP: "Waktu pengerjaan sudah habis.",
  NOT_TEAM_MEMBER: "Anda bukan anggota tim ini.",
  NOT_REPRESENTATIVE: "Hanya perwakilan tim yang dapat mengirim jawaban.",
  ALREADY_SUBMITTED: "Kamu sudah mengirim jawaban untuk giliran ini.",
  INSUFFICIENT_QUESTIONS:
    "Bank soal untuk level tersebut tidak cukup. Tambahkan soal atau ubah pilihan level.",
  INVALID_LEVEL: "Level harus bernilai 1 sampai 4.",
  LEVEL_NOT_SELECTED: "Masih ada tim yang belum memilih level.",
  LEVEL_MISMATCH: "Soal yang ditugaskan tidak sesuai level tim.",
  INVALID_ANSWER: "Jawaban belum lengkap atau formatnya tidak sesuai.",
  SCORE_OUT_OF_RANGE: "Nilai melebihi poin maksimum soal.",
  INVALID_TRANSITION: "Aksi tidak diizinkan pada status saat ini.",
  NO_TEAMS: "Room belum memiliki tim. Buat minimal satu tim sebelum memulai ronde.",
  NO_TEAM_MEMBERS:
    "Belum ada tim yang memiliki anggota. Tempatkan peserta ke tim terlebih dahulu.",
  UNASSIGNED_PARTICIPANTS:
    "Masih ada peserta yang belum masuk tim. Tempatkan semua peserta sebelum memulai ronde.",
  ROOM_IN_PROGRESS:
    "Room sedang berjalan atau dijeda. Selesaikan room terlebih dahulu sebelum menghapus.",
  PENDING_GRADING: "Masih ada jawaban yang belum dinilai.",
  TURN_NOT_ACTIVE: "Sekarang bukan giliran tim Anda. Tunggu moderator membuka soal tim.",
  TURN_IN_PROGRESS: "Masih ada tim yang sedang mengerjakan giliran ini.",
  NO_PENDING_TEAMS: "Semua tim sudah mendapat giliran.",
  NO_ACTIVE_TURN: "Tidak ada giliran yang sedang berjalan.",
  REVIEW_NOT_OPEN: "Pembahasan belum dibuka.",
  TEAM_NOT_FOUND: "Tim tidak ditemukan.",
  PARTICIPANT_NOT_FOUND: "Peserta tidak ditemukan.",
  ANSWER_NOT_FOUND: "Jawaban tidak ditemukan.",
  QUESTION_KEY_MISSING: "Soal ini belum memiliki kunci jawaban. Hubungi admin.",
};

export function readError(error: unknown): string {
  if (!error) return "Terjadi kesalahan.";
  const source = error as { message?: string; details?: string; hint?: string };
  const raw = source.message ?? String(error);

  const code = Object.keys(MESSAGES).find((key) => raw.includes(key));
  if (code) return MESSAGES[code];

  if (raw.includes("Anonymous sign-ins are disabled")) {
    return "Anonymous Sign-Ins belum diaktifkan di Supabase Auth.";
  }
  if (raw.includes("Failed to fetch") || raw.includes("fetch failed")) {
    return "Tidak dapat menghubungi Supabase. Periksa koneksi dan konfigurasi environment.";
  }
  if (raw.includes("Invalid API key")) {
    return "Supabase anon key tidak valid. Periksa .env.local.";
  }
  return raw;
}
