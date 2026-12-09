# SOSMIN

Game show administrasi organisasi berbasis tim. PRD/ERD lengkap ada di
[`ADMIN_QUEST_PRD_ERD.md`](./ADMIN_QUEST_PRD_ERD.md) (v1.1).

Stack: **Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Supabase
(PostgreSQL, Auth, Realtime, RPC) · Vercel**.

---

## Fitur MVP

-   Moderator membuat room dengan kode 6 karakter (alfabet tanpa I/O/0/1).
-   Peserta bergabung memakai **Supabase Anonymous Auth** (bukan nama bebas).
-   Moderator membuat tim, memindahkan peserta, dan menetapkan perwakilan.
-   Setiap tim memilih satu level (Basic / Intermediate / Advanced / Expert).
-   Distribusi soal memakai **maximum bipartite matching** per level:
    soal unik antartim, tidak mengulang soal yang pernah diterima tim.
-   Timer berbasis server, bisa dijeda/dilanjutkan tanpa kehilangan waktu.
-   Semua anggota tim dapat mengirim jawaban masing-masing untuk soal yang
    sama; satu jawaban per anggota per soal, skor tim adalah rata-rata anggota.
-   Pilihan ganda & benar/salah dinilai otomatis; esai/studi kasus manual.
-   Pembahasan menampilkan kunci, penjelasan, sumber, dan rubrik.
-   Leaderboard dihitung di database, bukan di browser.
-   Cron menutup ronde yang kedaluwarsa dan room `waiting` yang expired.

---

## 1. Setup Supabase

1.  Buat project di [supabase.com](https://supabase.com).
2.  Buka **Authentication → Providers → Anonymous Sign-Ins** dan aktifkan.
    Tanpa ini, peserta tidak bisa bergabung.
3.  Jalankan migration **berurutan** dari folder
    [`supabase/migrations`](./supabase/migrations) melalui **SQL Editor**,
    atau pakai Supabase CLI:

    ```bash
    supabase link --project-ref <PROJECT_REF>
    supabase db push
    ```

    Urutan file:

    | File | Isi |
    |------|-----|
    | `20261205000100_schema.sql` | ekstensi, enum, helper, tabel, index, trigger, publikasi Realtime |
    | `20261205000200_functions.sql` | seluruh RPC permainan, scoring, cron |
    | `20261205000300_rls.sql` | RLS + grant SELECT |
    | `20261205000400_seed_questions.sql` | 8 kategori + 22 soal contoh |

4.  Aktifkan Realtime untuk tabel yang sudah ditambahkan migration (biasanya
    otomatis). Realtime hanya mengirim baris yang lolos RLS.

### Verifikasi cepat setelah migration

Jalankan di SQL Editor untuk memastikan objek inti terbentuk:

```sql
-- Harus ada 22 soal contoh (20 pilihan ganda/benar-salah + 2 esai).
select difficulty_level, question_type, count(*)
from public.questions
group by 1, 2
order by 1, 2;

-- Semua tabel permainan harus ber-RLS.
select relname
from pg_class
where relnamespace = 'public'::regnamespace
  and relkind = 'r'
  and not relrowsecurity;

-- Tabel Realtime yang terdaftar.
select tablename
from pg_publication_tables
where pubname = 'supabase_realtime';

-- Fungsi kunci tersedia.
select proname
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in (
    'create_room', 'join_room', 'start_round', 'select_difficulty',
    'start_answering', 'submit_answer', 'open_review', 'grade_answer',
    'finish_round', 'get_room_state', 'get_my_question', 'get_review_round'
  )
order by proname;
```

Jumlah `count(*)` pada query pertama harus total 22 soal; query kedua harus
kosong (tidak ada tabel tanpa RLS).

> **pg_cron**: migration mencoba menjadwalkan `finalize_expired_rounds`
> (setiap 5 detik) dan `expire_rooms` (setiap 10 menit). Jika paket Supabase
> tidak mendukung `pg_cron`, bagian itu no-op. Guard di RPC tetap menutup
> ronde yang lewat waktu saat ada aksi berikutnya. Untuk produksi, tambahkan
> Scheduled Edge Function sebagai fallback.

---

## 2. Environment

Salin `.env.example` menjadi `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...

SEED_ADMIN_EMAIL=admin@adminquest.local
SEED_ADMIN_PASSWORD=ganti-dengan-password-kuat
SEED_ADMIN_NAME="Super Admin"
```

> **Penting:** `SEED_ADMIN_PASSWORD` di atas hanya contoh. Ganti dengan password
> kuat sebelum menjalankan seed atau sebelum deploy, lalu jangan pernah
> menuliskan password asli di README, commit message, atau file yang di-track
> git. `.env.local` sudah di-ignore, jadi simpan password asli di sana saja.

-   `NEXT_PUBLIC_*` aman untuk browser.
-   `SUPABASE_SERVICE_ROLE_KEY` **hanya** dipakai Server Action (bank soal,
    kategori, akun staf) dan script seed. Jangan pernah diekspos ke client.
-   Tanpa service role, aplikasi tetap bisa dipakai untuk permainan, tetapi
    halaman admin akan menampilkan pesan konfigurasi.

---

## 3. Seed akun Super Admin

```bash
npm install
npm run seed:staff
```

Script membuat (atau menyelaraskan) user Auth + baris `profiles` dengan role
`super_admin`. Login di `/moderator/login`.

---

## 4. Jalankan

```bash
npm run dev      # http://localhost:3000
npm run build    # cek produksi
npm start
```

---

## 5. Alur demo

1.  Login staf → `/moderator/dashboard` → **Buat room**.
2.  Buka room → buat 2–4 tim (mis. Nusantara, Cakrawala, Samudra).
3.  Buka `/join` di beberapa browser/incognito, masukkan kode + nama.
4.  Di konsol room, tempatkan setiap peserta ke tim dan pilih perwakilan.
5.  **Mulai ronde** → peserta memilih level.
6.  **Buka pengerjaan** → moderator membuka giliran tim pertama; timer berjalan
    untuk tim itu saja. **Semua anggota tim menjawab soal yang sama secara
    masing-masing**; giliran selesai setelah semua anggota mengirim atau waktu
    habis, lalu tekan **Buka giliran berikutnya** sampai semua tim mendapat
    giliran.
7.  **Buka pembahasan** → nilai esai/studi kasus, lihat kunci & penjelasan.
    Moderator juga bisa membuka pembahasan **satu tim** lewat tombol
    **Buka pembahasan tim** di kartu tim; tim lain tetap bermain sampai
    pembahasan seluruh ronde dibuka. Nilai tim adalah rata-rata nilai anggota.
8.  **Tutup ronde** → ulangi ronde berikutnya.
9.  **Akhiri room** → podium dan klasemen akhir.

Untuk mencoba manual grading, gunakan soal esai/studi kasus (level 3–4).

---

## 6. Struktur proyek

```
src/
  app/
    page.tsx                     landing
    join/                        form peserta
    play/                        antarmuka permainan peserta
    moderator/login/             login staf
    moderator/dashboard/         daftar & pembuatan room
    moderator/room/[id]/         konsol kontrol room
    admin/questions/             bank soal (Super Admin)
    admin/categories/            kategori
    admin/moderators/            akun staf
    admin/rooms/                 kelola & hapus room (Super Admin)
  actions/                       Server Actions (auth, room, soal, kategori, staf)
  components/                    UI bersama
  lib/
    supabase/{client,server,admin,env}.ts
    auth.ts  errors.ts  types.ts  utils.ts
  proxy.ts                       refresh sesi Supabase (Next.js 16)
supabase/migrations/             skema + RPC + RLS + seed
scripts/seed-staff.mjs           seed Super Admin
```

---

## 7. Keamanan yang sudah diterapkan

-   Kunci jawaban, penjelasan, rubrik, dan catatan penilaian berada di
    `question_answer_keys` **tanpa policy SELECT**. Peserta hanya menerima
    soal lewat RPC `get_my_question`; kunci baru terbuka lewat
    `get_review_round` saat ronde `review` atau saat moderator membuka
    pembahasan tim tersebut.
-   Hash token sesi peserta berada di `participant_sessions` (tanpa policy),
    sehingga tabel `participants` aman dipublikasikan ke Realtime.
-   Semua mutasi lewat RPC `SECURITY DEFINER` yang memvalidasi peran,
    kepemilikan room/tim, status ronde, dan waktu server.
-   Composite foreign key menjaga peserta/tim/ronde tetap satu room.
-   `round_questions` + `team_question_history` mencegah soal duplikat
    antartim dan pengulangan soal untuk tim yang sama.
-   Skor dihitung ulang di database setelah submit/penilaian; browser tidak
    pernah menjadi sumber kebenaran. Satu peserta hanya bisa mengirim satu
    jawaban per soal per ronde (unique index), dan skor tim adalah rata-rata
    seluruh anggota sehingga adil untuk tim dengan jumlah anggota berbeda.
-   Server Action admin memakai service role dan memeriksa `super_admin`.

---

## 8. Perintah SQL penting

| Operasi | RPC |
|---------|-----|
| Buat room | `create_room(name, max_teams, duration, questions_per_round)` |
| Gabung peserta | `join_room(code, display_name, session_token)` |
| Buat/atur tim | `create_team`, `assign_team`, `set_representative` |
| Mulai ronde | `start_round(room_id)` |
| Pilih level | `select_difficulty(team_round_id, level)` |
| Buka pengerjaan (giliran pertama) | `start_answering(round_id, force)` |
| Buka giliran berikutnya | `open_turn(round_id)` |
| Lewati giliran aktif | `skip_turn(round_id)` |
| Kirim jawaban (per anggota) | `submit_answer(team_round_id, answer_data)` |
| Buka review seluruh ronde | `open_review(round_id)` |
| Buka pembahasan satu tim | `open_review(round_id, team_round_id)` |
| Nilai manual | `grade_answer(answer_id, score, feedback)` |
| Tutup ronde/room | `finish_round`, `finish_room` |
| State klien | `get_room_state(room_code)` |
| Soal peserta | `get_my_question(team_round_id)` |
| Pembahasan | `get_review_round(round_id)` |

Semua nama fungsi SQL memakai `snake_case`; label operasi di dokumen memakai
tanda hubung agar mudah dibaca.

---

## 9. Troubleshooting

| Gejala | Penyebab / solusi |
|--------|-------------------|
| “Anonymous Sign-Ins belum diaktifkan” | Aktifkan di Supabase Auth → Providers. |
| “Kode room tidak ditemukan” | Migration/seed belum jalan, atau room kedaluwarsa (24 jam). |
| “Bank soal level X tidak cukup” | Tambah soal aktif pada level tersebut di `/admin/questions`. |
| Realtime tidak memperbarui | Pastikan tabel ada di publication `supabase_realtime` dan Realtime aktif. UI tetap polling tiap 2,5 detik. |
| Halaman admin minta service role | Isi `SUPABASE_SERVICE_ROLE_KEY` di `.env.local`, restart dev server. |
| Login staf gagal | Jalankan `npm run seed:staff`, atau buat akun lewat `/admin/moderators` setelah login Super Admin pertama. |
| `pg_cron` tidak tersedia | Abaikan notice; tambahkan Scheduled Edge Function untuk memanggil `finalize_expired_rounds()` dan `expire_rooms()`. |

---

## 10. Batasan MVP

-   Setiap tim mendapat giliran berurutan; hanya satu tim yang bisa menjawab
    pada satu waktu (`rounds.active_team_round_id`).
-   Semua anggota tim mengirim jawaban sendiri-sendiri; skor tim adalah
    rata-rata anggota (anggota yang tidak sempat menjawab dihitung 0), jadi
    maksimum poin tetap sebanding walau jumlah anggota tim berbeda.
-   Pembahasan bisa dibuka per tim di tengah ronde; tim lain tetap bermain
    sampai moderator membuka pembahasan seluruh ronde.
-   Satu nilai total per jawaban esai/studi kasus (rincian rubrik belum
    dipecah per kriteria).
-   Belum ada organisasi multi-tenant, unduhan laporan, atau mode offline.
-   Timer berjalan per giliran dan bergantung pada `pg_cron`/polling; tidak ada
    WebSocket timer khusus.

Dokumen desain lengkap, alasan keputusan, dan skema alternatif ada di
`ADMIN_QUEST_PRD_ERD.md`.
