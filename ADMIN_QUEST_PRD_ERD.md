# SOSMIN

## Product Requirements Document (PRD) & Entity Relationship Diagram (ERD)

**Dokumen:** PRD dan ERD\
**Produk:** SOSMIN\
**Deskripsi:** Interactive Administrative Learning Platform\
**Versi:** 1.1\
**Status:** Draft hasil audit kelayakan dan penyempurnaan skema; siap
dijadikan dasar migration setelah keputusan pada §13 divalidasi\
**Tanggal:** 5 Desember 2026

------------------------------------------------------------------------

# 1. Ringkasan Produk

SOSMIN adalah platform pembelajaran administrasi berbasis web yang
menggabungkan diskusi kelompok, permainan kompetitif, dan evaluasi
materi. Platform ini dirancang untuk membantu fungsionaris organisasi
memahami tata kelola administrasi melalui pengalaman belajar yang
interaktif.

Moderator membuat ruang permainan (*room*), peserta bergabung
menggunakan kode ruang, lalu moderator membagi peserta ke dalam tim.
Pada setiap ronde, masing-masing tim bebas memilih tingkat kesulitan
1--4. Sistem memberikan pertanyaan yang berbeda kepada setiap tim sesuai
tingkat kesulitan yang dipilih. Tim mendiskusikan pertanyaan dan satu
perwakilan mengirimkan jawaban final.

Setelah seluruh tim mengirimkan jawaban atau waktu habis, sistem
menampilkan hasil untuk dibahas bersama moderator. Poin dikumpulkan
sebagai skor tim dan ditampilkan pada leaderboard.

## 1.1 Tujuan Produk

-   Meningkatkan pemahaman fungsionaris terhadap administrasi
    organisasi.
-   Membuat pembelajaran SOP, surat-menyurat, proposal, LPJ, dan tata
    kelola administrasi lebih menarik.
-   Mendorong kolaborasi dan diskusi antarpeserta.
-   Memberikan evaluasi pemahaman melalui pertanyaan dan studi kasus.
-   Menyediakan platform yang dapat digunakan kembali oleh organisasi
    lain.

## 1.2 Sasaran Pengguna

  -----------------------------------------------------------------------
  Pengguna                            Kebutuhan utama
  ----------------------------------- -----------------------------------
  Super Admin                         Mengelola bank soal, kategori,
                                      moderator, dan data platform

  Moderator                           Membuat room, mengelola
                                      peserta/tim, menjalankan ronde, dan
                                      memandu pembahasan

  Peserta                             Bergabung ke room, berdiskusi
                                      dengan tim, memilih tingkat
                                      kesulitan, dan mengirim jawaban
  -----------------------------------------------------------------------

## 1.3 Prinsip Produk

-   **Collaborative:** jawaban merupakan hasil diskusi tim.
-   **Competitive:** tim memperoleh poin dan bersaing melalui
    leaderboard.
-   **Educational:** setiap ronde diakhiri pembahasan dan penjelasan.
-   **Flexible:** tim dapat memilih tingkat kesulitan pada setiap ronde.
-   **Moderator-assisted:** sistem mengotomatisasi proses teknis,
    sedangkan moderator mengendalikan jalannya pembelajaran.

## 1.4 Hasil Audit Kelayakan (v1.1)

**Kesimpulan: layak dibuat sebagai MVP.** Seluruh kebutuhan pada §2.1
dapat dipenuhi dengan Next.js App Router, TypeScript, Tailwind CSS, dan
Supabase (PostgreSQL, Auth, Realtime, Edge Functions) tanpa teknologi
tambahan di luar stack pada §9. Tidak ada kebutuhan yang secara teknis
mustahil; kompleksitas utamanya ada pada konsistensi state permainan,
timer, dan keamanan kunci jawaban.

Audit v1.0 menemukan delapan celah desain yang berpotensi membuat
implementasi tidak aman atau tidak konsisten. Semuanya sudah dikoreksi
di v1.1:

| # | Temuan | Dampak jika tidak diperbaiki | Perbaikan |
|---|--------|------------------------------|-----------|
| A1 | Peserta guest tidak memiliki identitas Supabase Auth, sehingga RLS dan Realtime tidak dapat mengenali peserta | RLS terpaksa dibuka lebar atau semua akses peserta harus lewat backend | Anonymous Sign-In Supabase + `participants.auth_user_id` (§15.3, §19.1) |
| A2 | `questions.explanation`, `source_reference`, dan `rubric` berada di tabel yang dibaca peserta | Kunci/penjelasan bocor sebelum tahap review karena RLS hanya membatasi baris, bukan kolom | Dipindahkan ke `question_answer_keys` (§15.9); soal dibaca lewat RPC `get_my_question` (§23.4) |
| A3 | Tidak ada constraint yang menjamin soal berbeda antartim dalam satu ronde | Dua tim dapat menerima soal yang sama | `round_questions.round_id` + UNIQUE (`round_id`, `question_id`) (§15.12, §18.1) |
| A4 | Riwayat soal per tim tersebar dan sulit divalidasi secara atomik | Tim dapat menerima soal berulang | Tabel `team_question_history` + UNIQUE (`room_id`, `team_id`, `question_id`) (§15.16) |
| A5 | Pause tidak menyimpan sisa waktu | Resume dapat menambah atau mengurangi waktu secara tidak adil | `rounds.paused_at` dan `rounds.total_paused_ms` (§15.10, §5.4) |
| A6 | Tidak ada mekanisme yang menutup ronde otomatis saat waktu habis | Ronde menggantung bila moderator tidak menekan tombol | Guard di RPC + job `pg_cron` `finalize_expired_rounds()` (§6.3, §23.6) |
| A7 | Integritas `team_members` tidak menjamin peserta dan tim berasal dari room yang sama | Peserta dapat dimasukkan ke tim dari room lain | `team_members.room_id` + composite foreign key (§15.5, §18.1) |
| A8 | Alur penilaian dan finalisasi skor belum eksplisit | Leaderboard dapat menampilkan skor yang belum final | `answers.grading_status`, `answers.max_points`, `scores.max_points`, `scores.graded_at` (§15.13–§15.14, §5.6) |

Selain delapan temuan di atas, keputusan terbuka pada §13 v1.0 telah
ditetapkan agar skema dan aturan backend tidak ambigu. Detail teknis
implementasi (DDL, RLS, kontrak RPC, algoritma distribusi soal, dan
rencana pengujian) ada pada Bagian III (§23–§29).

------------------------------------------------------------------------

# 2. Ruang Lingkup Produk

## 2.1 Cakupan MVP

MVP (Minimum Viable Product) mencakup:

1.  Autentikasi akun moderator dan super admin.
2.  Pembuatan room dengan kode unik.
3.  Peserta bergabung menggunakan kode room dan nama tampilan tanpa
    membuat akun.
4.  Pengelolaan peserta dan pembagian tim oleh moderator.
5.  Pemilihan tingkat kesulitan oleh setiap tim pada setiap ronde.
6.  Distribusi satu pertanyaan berbeda untuk setiap tim pada setiap
    ronde.
7.  Dukungan tipe soal pilihan ganda, benar/salah, esai, dan studi
    kasus.
8.  Timer bersama dengan durasi awal 60 detik dan dapat diatur
    moderator.
9.  Pengiriman satu jawaban final oleh satu perwakilan tim.
10. Penguncian jawaban ketika dikirim atau waktu habis.
11. Penilaian otomatis untuk pilihan ganda dan benar/salah.
12. Penilaian manual oleh moderator untuk esai dan studi kasus.
13. Tampilan hasil, pembahasan, dan leaderboard tim.
14. Kontrol moderator untuk memulai, menjeda, melanjutkan, membuka
    pembahasan, berpindah ronde, dan mengakhiri permainan.
15. Pembaruan status secara realtime.
16. Pemulihan sesi peserta setelah refresh halaman selama sesi room
    masih berlaku.

## 2.2 Di Luar Cakupan MVP

Fitur berikut dapat dipertimbangkan untuk versi lanjutan:

-   Turnamen lintas room.
-   Akun permanen untuk seluruh peserta.
-   Analitik pembelajaran mendalam dan laporan individu.
-   Pembuatan soal berbantuan AI.
-   Mode permainan mandiri tanpa moderator.
-   Sistem badge, achievement, dan reward.
-   Integrasi dengan LMS atau sistem akademik.
-   Bank soal publik yang dapat dibagikan antarorganisasi.

------------------------------------------------------------------------

# 3. Peran dan Hak Akses

## 3.1 Super Admin

Super Admin memiliki akses tingkat platform untuk:

-   Membuat, mengubah, mengarsipkan, dan menghapus kategori.
-   Membuat, mengubah, mengaktifkan, dan menonaktifkan pertanyaan.
-   Menentukan tipe soal, tingkat kesulitan, dan bobot poin.
-   Mengelola akun moderator.
-   Melihat dan mengelola room sesuai kebijakan platform.

## 3.2 Moderator

Moderator memiliki akses terhadap room yang dibuat atau ditugaskan
kepadanya untuk:

-   Membuat dan mengatur room.
-   Melihat peserta yang bergabung.
-   Membuat tim dan mengatur anggota tim.
-   Menentukan durasi pengerjaan.
-   Memulai, menjeda, melanjutkan, dan mengakhiri ronde.
-   Membuka tahap pembahasan.
-   Memeriksa serta memberi nilai pada jawaban esai dan studi kasus.
-   Melihat skor dan leaderboard.

## 3.3 Peserta

Peserta dapat:

-   Bergabung ke room menggunakan kode.
-   Memasukkan nama tampilan.
-   Melihat informasi room dan timnya.
-   Melihat pertanyaan milik timnya ketika ronde berlangsung.
-   Memilih tingkat kesulitan sebagai keputusan tim.
-   Mengirim jawaban final jika memiliki hak sebagai perwakilan tim.
-   Melihat status pengiriman, hasil ronde, pembahasan, dan leaderboard.

Peserta tidak dapat:

-   Mengubah skor.
-   Mengubah jawaban setelah dikirim.
-   Melihat pertanyaan tim lain sebelum tahap pembahasan.
-   Melihat kunci jawaban sebelum tahap pembahasan.
-   Mengubah status room atau ronde.

------------------------------------------------------------------------

# 4. Alur Penggunaan Utama

## 4.1 Alur Moderator

1.  Moderator masuk ke dashboard.
2.  Moderator membuat room dan mengatur nama room, jumlah tim maksimal,
    serta durasi pengerjaan.
3.  Sistem membuat kode room yang unik.
4.  Moderator membagikan kode room kepada peserta.
5.  Peserta bergabung menggunakan kode room dan nama tampilan.
6.  Moderator membagi peserta ke dalam tim.
7.  Moderator menentukan atau mengonfirmasi perwakilan setiap tim.
8.  Moderator memulai ronde.
9.  Sistem membuka tahap pemilihan tingkat kesulitan.
10. Setelah semua tim memilih tingkat kesulitan, moderator memulai tahap
    pengerjaan.
11. Sistem membagikan pertanyaan berbeda kepada setiap tim dan memulai
    timer bersama.
12. Moderator memantau status pengerjaan.
13. Setelah semua tim mengirim jawaban atau waktu habis, sistem mengunci
    jawaban dan masuk ke tahap pembahasan.
14. Moderator memandu pembahasan dan melakukan penilaian manual jika
    diperlukan.
15. Sistem memperbarui skor dan leaderboard.
16. Moderator memulai ronde berikutnya atau mengakhiri permainan.

## 4.2 Alur Peserta

1.  Peserta membuka halaman bergabung.
2.  Peserta memasukkan kode room dan nama tampilan.
3.  Sistem memvalidasi kode room dan mendaftarkan peserta.
4.  Peserta menunggu moderator membagikan tim.
5.  Peserta melihat anggota dan perwakilan tim.
6.  Ketika ronde dimulai, tim memilih tingkat kesulitan.
7.  Sistem menampilkan pertanyaan yang ditugaskan kepada tim.
8.  Tim berdiskusi dalam waktu yang tersedia.
9.  Perwakilan mengirim satu jawaban final.
10. Peserta menunggu tim lain menyelesaikan jawaban.
11. Sistem menampilkan hasil dan pembahasan.
12. Peserta melihat skor tim dan leaderboard.

------------------------------------------------------------------------

# 5. Aturan Permainan

## 5.1 Pemilihan Tingkat Kesulitan

Setiap tim memilih satu tingkat kesulitan pada setiap ronde. Pilihan
dapat berubah antarronde dan tidak harus sama dengan pilihan tim lain.

  Level   Nama           Karakteristik soal                                 Poin dasar
  ------- -------------- ------------------------------------------------ ------------
  1       Basic          Definisi dan pemahaman dasar administrasi                 100
  2       Intermediate   Prosedur, alur kerja, dan penerapan SOP                   200
  3       Advanced       Analisis masalah dan pemecahan kendala                    300
  4       Expert         Studi kasus kompleks dan pengambilan keputusan            500

Poin di atas merupakan konfigurasi awal yang dapat diubah oleh Super
Admin. Poin final diberikan berdasarkan hasil penilaian, bukan
semata-mata karena tim memilih level tertentu.

Ketentuan pemilihan:

-   Satu tim hanya memiliki satu level aktif per ronde.
-   Anggota tim mana pun boleh memilih level, tetapi perubahan setelah
    pemilihan hanya dapat dilakukan selama ronde masih `selecting`.
-   Setiap pemilihan/perubahan dicatat pada `room_events` agar moderator
    dapat menelusuri keputusan tim.
-   Moderator dapat memaksa mulai meskipun belum semua tim memilih
    (lihat §13); tim yang belum memilih menjadi `skipped`.

## 5.2 Distribusi Pertanyaan

-   Setiap tim menerima satu pertanyaan pada setiap ronde untuk MVP.
-   Pertanyaan antartim dalam satu ronde harus berbeda.
-   Pertanyaan harus sesuai dengan tingkat kesulitan yang dipilih tim.
-   Pertanyaan yang sudah digunakan oleh suatu tim dalam room yang sama
    tidak boleh diberikan kembali kepada tim tersebut.
-   Dalam satu ronde, satu pertanyaan tidak boleh diberikan kepada dua
    tim berbeda, meskipun tim tersebut memilih level yang sama.
-   Sistem harus memeriksa ketersediaan soal sebelum ronde dimulai.
-   Jika bank soal tidak mencukupi, sistem memberi peringatan kepada
    moderator dan tidak memaksakan distribusi yang melanggar aturan.
-   Distribusi pertanyaan dilakukan secara aman di sisi server dalam satu
    transaksi dengan lock per room (`pg_advisory_xact_lock`) agar dua
    permintaan bersamaan tidak memilih soal yang sama.
-   Algoritma distribusi menggunakan pencocokan (matching) tim-ke-soal,
    bukan sekadar `ORDER BY random()`, sehingga ketidakcukupan bank soal
    terdeteksi sebelum ronde dimulai. Detail ada pada §26.2.

## 5.3 Tipe Pertanyaan

  Tipe              Bentuk jawaban               Penilaian
  ----------------- ---------------------------- ---------------------------
  Multiple choice   Memilih satu opsi            Otomatis
  True/false        Benar atau salah             Otomatis
  Essay             Teks bebas                   Manual oleh moderator
  Case study        Analisis atau solusi kasus   Manual menggunakan rubrik

## 5.4 Timer

-   Durasi awal: 60 detik.
-   Moderator dapat mengatur durasi sebelum ronde dimulai.
-   Timer dimulai ketika moderator membuka tahap pengerjaan, bukan
    ketika tim pertama memilih level.
-   Waktu dihitung berdasarkan timestamp server.
-   Ketika waktu habis, sistem mengunci seluruh pengiriman jawaban.
-   Tim yang belum mengirim jawaban ditandai sebagai timeout.
-   Moderator dapat menjeda dan melanjutkan permainan sesuai kontrol
    room.
-   Saat room dijeda, `rounds.paused_at` diisi dan `ends_at` tidak
    berubah. Saat dilanjutkan, `rounds.total_paused_ms` ditambah durasi
    jeda dan `ends_at` digeser sebesar durasi tersebut. Dengan begitu
    sisa waktu tetap sama dan tidak ada waktu yang hilang atau
    bertambah.
-   Klien menghitung sisa waktu dari `ends_at` dan offset jam server,
    bukan dari timer lokal perangkat.
-   Ronde yang waktunya habis ditutup otomatis oleh guard RPC dan job
    `pg_cron`, sehingga moderator tidak harus menekan tombol tepat
    waktu.

## 5.5 Pengiriman Jawaban

-   Setiap tim hanya memiliki satu jawaban final per ronde.
-   Hanya peserta yang ditetapkan sebagai perwakilan tim yang dapat
    mengirim jawaban.
-   Jawaban yang sudah dikirim tidak dapat diubah oleh peserta.
-   Pengiriman divalidasi di server berdasarkan keanggotaan tim, status
    ronde, batas waktu, dan status pengiriman sebelumnya.
-   Jika perwakilan terputus, moderator dapat menetapkan perwakilan
    pengganti sesuai kebijakan operasional.
-   Perwakilan boleh diganti moderator selama ronde berstatus
    `answering` dan tim belum mengirim jawaban. Setelah jawaban
    tersimpan, pergantian tidak mengubah jawaban ronde tersebut.
-   Pengiriman ganda dicegah oleh UNIQUE (`team_round_id`) pada tabel
    `answers`. RPC `submit-answer` mengembalikan error yang jelas dan
    tidak pernah menimpa jawaban yang sudah ada.
-   `answer_data` divalidasi sesuai tipe soal (misalnya
    `multiple_choice` wajib berisi `option_label` yang valid) dan
    dibatasi ukurannya untuk mencegah payload berlebihan.

## 5.6 Penilaian dan Skor

-   Pilihan ganda dan benar/salah dinilai otomatis berdasarkan kunci
    jawaban.
-   Esai dan studi kasus dinilai moderator.
-   Studi kasus dapat menggunakan rubrik dengan beberapa kriteria.
-   Skor dihitung dan disimpan di sisi server.
-   Peserta tidak dapat mengirim atau mengubah nilai.
-   MVP tidak menggunakan bonus kecepatan agar fokus penilaian tetap
    pada ketepatan dan kualitas diskusi.
-   Skor setiap ronde dicatat agar riwayat dan leaderboard dapat
    dihitung kembali.
-   Setiap jawaban memiliki `grading_status`: `pending`, `auto_graded`,
    atau `manually_graded`. Skor tim baru dianggap final setelah seluruh
    jawaban pada ronde tersebut berstatus graded, atau tim berstatus
    `timeout`/`skipped`.
-   Nilai objektif adalah `base_points` jika benar dan 0 jika salah.
    Nilai esai/studi kasus tidak boleh melebihi `answers.max_points`.
-   `scores.total_points` dihitung sebagai `base_points + bonus_points`
    oleh database (generated column), bukan oleh klien.
-   Moderator boleh mengubah nilai sampai ronde berstatus `finished`.
    Setiap perubahan dicatat pada `room_events` dan skor dihitung ulang
    dalam transaksi yang sama.
-   Leaderboard menampilkan skor sementara (provisional) selama masih
    ada jawaban `pending`, dan menandainya sebagai belum final.

## 5.7 Pembahasan

Pembahasan dimulai setelah seluruh tim mengirim jawaban atau waktu
habis. Pada tahap ini moderator dapat menampilkan:

-   Pertanyaan.
-   Jawaban yang dikirim setiap tim.
-   Kunci atau jawaban yang diharapkan.
-   Status benar/salah atau nilai manual.
-   Penjelasan jawaban.
-   Referensi SOP, aturan, atau dokumen sumber.
-   Catatan pembelajaran dari moderator.

Akses baca jawaban tim lain dan kunci jawaban baru dibuka oleh RLS
ketika `rounds.status = 'review'`. Sebelum itu, RPC tidak mengembalikan
field tersebut sama sekali.

Kunci jawaban dan pertanyaan tim lain tidak boleh dikirim kepada peserta
sebelum tahap pembahasan.

------------------------------------------------------------------------

# 6. Status dan State Machine

## 6.1 Status Room

  -----------------------------------------------------------------------
  Status                              Makna
  ----------------------------------- -----------------------------------
  `waiting`                           Room tersedia dan menunggu peserta
                                      atau dimulainya permainan

  `active`                            Permainan sedang berlangsung

  `paused`                            Permainan dijeda oleh moderator

  `finished`                          Permainan telah berakhir
  -----------------------------------------------------------------------

Aturan transisi room:

-   `waiting` → `active` hanya melalui `start-round` pertama.
-   `active` → `paused` hanya jika ada ronde berjalan; `paused` →
    `active` mengembalikan ronde ke status semula tanpa kehilangan
    waktu.
-   `active`/`paused` → `finished` hanya melalui `finish-room`.
-   `finished` bersifat final; tidak ada transisi keluar.
-   Room `waiting` yang melewati `expires_at` ditutup otomatis oleh job
    `expire-rooms`.

## 6.2 Status Ronde

  Status        Makna
  ------------- ---------------------------------------------------
  `selecting`   Tim memilih tingkat kesulitan
  `answering`   Pertanyaan telah dibagikan dan timer berjalan
  `review`      Jawaban ditampilkan untuk evaluasi dan pembahasan
  `finished`    Ronde selesai

Alur normal:

``` text
waiting
   |
   v
selecting
   |
   v
answering
   |
   v
review
   |
   +------> selecting (ronde berikutnya)
   |
   v
finished
```

Room dapat dijeda oleh moderator. Ketika dilanjutkan, sistem harus
memulihkan status dan waktu berdasarkan data server, bukan hanya state
pada browser.

Ketentuan tambahan:

-   Ronde yang dijeda tetap pada statusnya (`selecting` atau
    `answering`). Status jeda dibaca dari `rooms.status = 'paused'` dan
    `rounds.paused_at`, bukan dengan menambah status baru pada ronde.
-   `answering` → `review` terjadi otomatis ketika semua tim berstatus
    `submitted`, `timeout`, atau `skipped`, atau ketika
    `now() >= rounds.ends_at` dan ronde tidak sedang dijeda.
-   `review` → `finished` hanya melalui aksi moderator setelah
    pembahasan dan penilaian selesai.

## 6.3 Aturan Transisi

-   Ronde hanya dapat dimulai jika room berstatus aktif dan tim sudah
    tersedia.
-   Tahap pengerjaan hanya dapat dibuka setelah distribusi pertanyaan
    berhasil.
-   Tahap pembahasan dibuka ketika semua tim sudah mengirim jawaban atau
    timer habis.
-   Ronde berikutnya tidak boleh dimulai sebelum ronde sebelumnya
    selesai.
-   Room hanya berstatus `finished` setelah moderator mengakhiri
    permainan.
-   Transisi status dilakukan melalui operasi backend yang tervalidasi.
-   Semua transisi mengunci baris `rooms` dan `rounds` terkait dengan
    `SELECT ... FOR UPDATE` agar idempoten dan aman terhadap request
    bersamaan.
-   Transisi `answering` → `review` dijaga dua lapis: guard pada setiap
    RPC dan job `pg_cron` `finalize_expired_rounds()` setiap 5 detik.
    Guard mencegah aksi setelah waktu habis; job memastikan status
    berubah walau tidak ada request dari klien.
-   Setelah room `finished`, seluruh RPC yang mengubah permainan menolak
    permintaan, kecuali operasi baca dan ekspor hasil.

------------------------------------------------------------------------

# 7. Kebutuhan Fungsional

  -----------------------------------------------------------------------
  ID                      Kebutuhan               Prioritas
  ----------------------- ----------------------- -----------------------
  FR-01                   Sistem menyediakan      Must
                          login untuk Super Admin 
                          dan Moderator           

  FR-02                   Moderator dapat membuat Must
                          room dengan kode unik   

  FR-03                   Peserta dapat bergabung Must
                          menggunakan kode room   
                          dan nama tampilan       

  FR-04                   Moderator dapat membuat Must
                          tim dan mengatur        
                          anggota                 

  FR-05                   Moderator dapat         Must
                          menetapkan perwakilan   
                          tim                     

  FR-06                   Setiap tim dapat        Must
                          memilih level 1--4 pada 
                          setiap ronde            

  FR-07                   Sistem membagikan       Must
                          pertanyaan berbeda      
                          sesuai level tim        

  FR-08                   Sistem mendukung empat  Must
                          tipe pertanyaan         

  FR-09                   Moderator dapat         Must
                          mengatur durasi timer   

  FR-10                   Sistem menjalankan      Must
                          timer berdasarkan waktu 
                          server                  

  FR-11                   Perwakilan tim dapat    Must
                          mengirim satu jawaban   
                          final                   

  FR-12                   Sistem mengunci jawaban Must
                          setelah dikirim atau    
                          timeout                 

  FR-13                   Sistem menilai pilihan  Must
                          ganda dan benar/salah   
                          secara otomatis         

  FR-14                   Moderator dapat menilai Must
                          esai dan studi kasus    

  FR-15                   Sistem menampilkan      Must
                          hasil dan pembahasan    
                          setelah ronde           

  FR-16                   Sistem menghitung skor  Must
                          dan menampilkan         
                          leaderboard tim         

  FR-17                   Moderator dapat         Must
                          mengendalikan status    
                          permainan               

  FR-18                   Sistem memperbarui      Must
                          informasi room secara   
                          realtime                

  FR-19                   Peserta dapat           Should
                          memulihkan sesi setelah 
                          refresh                 

  FR-20                   Sistem mencatat riwayat Should
                          ronde dan skor          

  FR-21                   Sistem memberi          Must
                          peringatan ketika bank  
                          soal tidak mencukupi    

  FR-22                   Super Admin dapat       Must
                          mengelola kategori dan  
                          bank soal               
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 8. Kebutuhan Nonfungsional

## 8.1 Keamanan

-   Gunakan Row Level Security (RLS) pada tabel yang dapat diakses
    melalui Supabase client.
-   Validasi seluruh operasi penting di backend.
-   Simpan hash token sesi peserta, bukan token mentah, pada tabel
    privat `participant_sessions` (§15.17).
-   Kunci jawaban disimpan pada tabel privat yang tidak dapat dibaca
    langsung oleh peserta.
-   Skor hanya dapat ditulis oleh fungsi backend yang berwenang.
-   Peserta hanya dapat mengakses data room dan tim sesuai hak aksesnya.
-   Jangan mengirim kunci jawaban atau pertanyaan tim lain sebelum tahap
    review.
-   Peserta memakai Supabase Anonymous Sign-In sehingga `auth.uid()`
    tersedia untuk RLS dan Realtime. `participants.auth_user_id` unik per
    room dan hanya menunjuk ke user anonymous yang dibuat saat join.
-   Kolom sensitif (kunci, penjelasan, rubrik) tidak berada pada tabel
    yang dapat dibaca peserta. RLS tidak dapat menyembunyikan kolom, jadi
    pemisahan tabel adalah kontrol utamanya.
-   Semua RPC `SECURITY DEFINER` wajib menetapkan `search_path = ''` dan
    memvalidasi `auth.uid()`, peran, serta kepemilikan room/team sebelum
    menulis data.
-   Join room dibatasi dengan rate limit per IP/room, validasi panjang
    dan karakter nama tampilan, serta penolakan nama duplikat dalam room
    yang sama.
-   Kunci jawaban tidak pernah dikirim ke klien sebelum
    `rounds.status = 'review'`; setelah review pun hanya untuk room yang
    diikuti pengguna.

## 8.2 Performa dan Realtime

-   Perubahan status ronde, peserta, pengiriman jawaban, dan leaderboard
    diperbarui secara realtime.
-   Timer menggunakan timestamp server agar tidak bergantung pada jam
    perangkat.
-   Operasi distribusi soal dan pengiriman jawaban harus atomik untuk
    menghindari data ganda atau kondisi balapan (*race condition*).
-   UI harus tetap menampilkan status yang benar setelah refresh atau
    koneksi terputus sementara.
-   Klien menghitung offset jam terhadap server sekali saat terhubung
    (`select now()`), lalu menghitung sisa waktu dari `ends_at`. Timer
    lokal tidak pernah menjadi sumber kebenaran.
-   Channel Realtime yang disarankan: `room:{room_id}` untuk status
    room/ronde/skor dan `team:{team_id}` untuk data tim. RLS menentukan
    baris yang boleh diterima; payload sensitif tidak dikirim melalui
    broadcast publik.
-   Saat reconnect, klien mengambil snapshot penuh lewat
    `get_room_state` sebelum berlangganan kembali, sehingga event yang
    terlewat tidak membuat state klien menyimpang.
-   Update `scores` dan `team_rounds` dikirim sebagai event ringan;
    klien tidak menghitung ulang skor sendiri.

## 8.3 Kompatibilitas

-   Berbasis web dan responsif untuk desktop, tablet, dan ponsel.
-   Mendukung browser modern.
-   Tampilan peserta dioptimalkan untuk layar ponsel, sedangkan
    dashboard moderator dioptimalkan untuk desktop tetapi tetap
    responsif.

## 8.4 Identitas Visual

-   Nama produk: **SOSMIN**.
-   Deskripsi: *Interactive Administrative Learning Platform*.
-   Tagline: **Think smart. Organize better.**
-   Warna primer: putih `#FFFFFF`.
-   Aksen utama: electric red `#FF1744`.
-   Aksen aktif/hover: deep red `#D50032`.
-   Latar sekunder: soft gray `#F5F5F5`.
-   Teks utama: charcoal `#171717`.
-   Gaya visual: minimalis, bersih, modern, dan kompetitif.
-   Font yang direkomendasikan: Plus Jakarta Sans atau Inter.
-   Logo organisasi dan logo Biro Kestari sementara menggunakan dummy
    placeholder terpisah. File logo harus mudah diganti tanpa mengubah
    komponen utama UI.

------------------------------------------------------------------------

# 9. Rekomendasi Teknologi

  -----------------------------------------------------------------------
  Lapisan                 Teknologi               Kegunaan
  ----------------------- ----------------------- -----------------------
  Frontend                Next.js App Router      Struktur aplikasi web

  Bahasa                  TypeScript              Type safety

  Styling                 Tailwind CSS            Desain responsif

  Database                Supabase PostgreSQL     Penyimpanan data

  Authentication          Supabase Auth           Akun moderator dan
                                                  admin

  Realtime                Supabase Realtime       Sinkronisasi status
                                                  permainan

  Backend                 Supabase Edge Functions Validasi dan operasi
                          / PostgreSQL RPC        penting

  Deployment              Vercel                  Hosting frontend

  Version control         Git dan GitHub          Pengelolaan kode
  -----------------------------------------------------------------------

Operasi penting seperti distribusi pertanyaan, pengiriman jawaban,
penilaian, dan penambahan skor harus dijalankan melalui backend yang
tervalidasi. Jangan mempercayai perhitungan skor dari browser.

------------------------------------------------------------------------

# 10. Struktur Halaman

  Halaman                  Pengguna      Fungsi
  ------------------------ ------------- ---------------------------------
  `/`                      Semua         Landing page SOSMIN
  `/join`                  Peserta       Form bergabung dengan kode room
  `/room/[code]`           Peserta       Lobby dan antarmuka permainan
  `/moderator/login`       Moderator     Login moderator
  `/moderator/dashboard`   Moderator     Daftar dan pengelolaan room
  `/moderator/room/[id]`   Moderator     Kontrol permainan dan peserta
  `/admin/login`           Super Admin   Login admin
  `/admin/questions`       Super Admin   Pengelolaan bank soal
  `/admin/categories`      Super Admin   Pengelolaan kategori
  `/admin/moderators`      Super Admin   Pengelolaan moderator

------------------------------------------------------------------------

# 11. Kriteria Penerimaan MVP

MVP dapat dianggap memenuhi kebutuhan awal apabila:

1.  Moderator berhasil membuat room dan memperoleh kode unik.
2.  Peserta dapat bergabung dengan kode yang valid.
3.  Moderator dapat membagi peserta ke dalam tim.
4.  Setiap tim dapat memilih satu tingkat kesulitan pada setiap ronde.
5.  Sistem memberikan soal berbeda untuk setiap tim sesuai level.
6.  Timer berjalan serentak berdasarkan waktu server.
7.  Hanya perwakilan tim yang dapat mengirim jawaban final.
8.  Sistem menolak pengiriman ganda dan pengiriman setelah batas waktu.
9.  Jawaban pilihan ganda dan benar/salah dinilai otomatis.
10. Moderator dapat memberi nilai untuk esai dan studi kasus.
11. Setelah semua tim menjawab atau waktu habis, sistem membuka tahap
    pembahasan.
12. Skor dan leaderboard diperbarui sesuai hasil penilaian.
13. Peserta tidak dapat mengakses kunci jawaban sebelum pembahasan.
14. Refresh halaman tidak menyebabkan hilangnya status permainan yang
    tersimpan.
15. Moderator dapat mengakhiri room.

------------------------------------------------------------------------

# 12. Risiko dan Mitigasi

  -----------------------------------------------------------------------
  Risiko                  Dampak                  Mitigasi
  ----------------------- ----------------------- -----------------------
  Bank soal tidak cukup   Ronde tidak dapat       Validasi ketersediaan
                          membagikan soal unik    soal sebelum ronde

  Koneksi peserta         Peserta kehilangan      Simpan state di
  terputus                tampilan permainan      database dan pulihkan
                                                  saat reconnect

  Dua peserta mengirim    Jawaban ganda           Validasi atomik dan
  jawaban bersamaan                               constraint unik di
                                                  database

  Timer perangkat tidak   Waktu pengerjaan tidak  Gunakan timestamp
  sinkron                 adil                    server

  Kunci jawaban bocor     Permainan tidak adil    Pisahkan tabel kunci
                                                  jawaban dan batasi
                                                  akses

  Skor dimanipulasi dari  Leaderboard tidak valid Hitung dan simpan skor
  client                                          di backend

  Moderator terputus      Permainan terhenti      Pulihkan status dari
                                                  database saat moderator
                                                  kembali

  Perwakilan tim tidak    Tim tidak dapat         Moderator dapat
  tersedia                mengirim jawaban        mengganti perwakilan
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 13. Keputusan Produk yang Ditetapkan untuk MVP

Daftar pertanyaan terbuka pada v1.0 telah diputuskan agar skema database
dan aturan backend tidak ambigu. Keputusan berikut berlaku untuk MVP dan
tercermin pada §15–§20 serta DDL pada §23.

| # | Pertanyaan | Keputusan MVP | Konsekuensi teknis |
|---|-----------|---------------|--------------------|
| 1 | Peserta pindah tim setelah permainan dimulai? | Tidak. Perpindahan hanya saat room `waiting`. | RPC `assign-team` menolak jika sudah ada ronde yang dimulai. |
| 2 | Moderator boleh memaksa mulai saat belum semua tim memilih level? | Boleh, dengan konfirmasi eksplisit di UI. | Tim yang belum memilih ditandai `skipped`. |
| 3 | Tim yang belum memilih mendapat level otomatis? | Tidak. | `selected_level` tetap NULL; tim tidak menerima soal dan tidak dapat submit. |
| 4 | Jawaban kosong akibat timeout? | 0 poin, tanpa baris `answers`; `team_rounds.status = 'timeout'`. | Skor 0 tetap dicatat pada `scores`. |
| 5 | Moderator dapat mengubah nilai setelah review? | Boleh sampai ronde `finished`. | `grade-answer` mencatat `room_events` dan menghitung ulang skor. |
| 6 | Satu moderator mengelola beberapa organisasi? | Tidak untuk MVP. | `profiles` belum memiliki `organization_id`. |
| 7 | Bank soal/identitas visual per organisasi? | Tidak untuk MVP. | Branding lewat konfigurasi frontend; skema siap ditambah `organizations` di v2. |
| 8 | Room memiliki batas waktu? | Ya, `expires_at` default 24 jam. | Job `expire-rooms` menutup room `waiting` yang kedaluwarsa. |
| 9 | Perwakilan dapat diganti di tengah ronde? | Boleh sebelum tim mengirim jawaban. | RPC `set-representative` memeriksa belum ada baris `answers`. |

Keputusan tambahan yang mengikat implementasi:

-   Satu peserta hanya boleh berada pada satu tim dalam satu room, dan
    tim/peserta wajib berasal dari room yang sama (dijaga composite FK).
-   Setelah room `finished`, data tidak dapat diubah lagi.
-   Peserta yang bergabung setelah permainan dimulai ditolak; ia harus
    menunggu room berikutnya.
-   Nilai esai/studi kasus tidak boleh melebihi poin dasar soal yang
    ditetapkan Super Admin.
-   Soal yang sudah dipakai satu tim tidak boleh diberikan lagi kepada
    tim tersebut, tetapi boleh dipakai tim lain pada ronde berbeda.

------------------------------------------------------------------------

# BAGIAN II --- ENTITY RELATIONSHIP DIAGRAM (ERD)

# 14. Prinsip Perancangan Database

Database menggunakan PostgreSQL melalui Supabase. Desain dibuat
relasional agar data room, tim, peserta, ronde, pertanyaan, jawaban, dan
skor dapat dikelola secara konsisten.

Prinsip utama:

-   Satu room dapat memiliki banyak peserta, tim, dan ronde.
-   Satu peserta hanya boleh menjadi anggota satu tim dalam room yang
    sama.
-   Satu ronde memiliki satu entri pengerjaan untuk setiap tim.
-   Satu entri pengerjaan tim memiliki satu pertanyaan pada MVP.
-   Satu entri pengerjaan tim hanya memiliki satu jawaban final.
-   Skor dicatat per tim per ronde.
-   Kunci jawaban dipisahkan dari data pertanyaan yang boleh dibaca
    peserta.

# 15. Daftar Entitas

## 15.1 `profiles`

Menyimpan profil akun internal, yaitu Super Admin dan Moderator.

  Kolom          Tipe          Keterangan
  -------------- ------------- --------------------------------------
  `id`           UUID          PK; terhubung dengan `auth.users.id`
  `full_name`    VARCHAR       Nama pengguna
  `role`         ENUM          `super_admin` atau `moderator`
  `is_active`    BOOLEAN       Status akun; nonaktif tidak boleh login
  `created_at`   TIMESTAMPTZ   Waktu pembuatan
  `updated_at`   TIMESTAMPTZ   Waktu pembaruan

## 15.2 `rooms`

Menyimpan ruang permainan.

  Kolom                         Tipe           Keterangan
  ----------------------------- -------------- -------------------------------------------
  `id`                          UUID           PK
  `room_code`                   VARCHAR(12)    Kode unik untuk peserta
  `room_name`                   VARCHAR(120)   Nama room
  `host_id`                     UUID           FK ke `profiles.id`
  `status`                      ENUM           `waiting`, `active`, `paused`, `finished`
  `max_teams`                   INT            Batas jumlah tim
  `question_duration_seconds`   INT            Durasi pengerjaan
  `current_round_number`        INT            Nomor ronde aktif
  `created_at`                  TIMESTAMPTZ    Waktu pembuatan
  `updated_at`                  TIMESTAMPTZ    Waktu pembaruan
  `expires_at`                  TIMESTAMPTZ    Batas berlaku room, default 24 jam
  `finished_at`                 TIMESTAMPTZ    Waktu selesai, nullable

## 15.3 `participants`

Menyimpan identitas peserta guest dalam sebuah room.

  Kolom                  Tipe          Keterangan
  ---------------------- ------------- -------------------------------------
  `id`                   UUID          PK
  `room_id`              UUID          FK ke `rooms.id`
  `auth_user_id`         UUID          FK ke `auth.users.id`; user anonymous Supabase
  `display_name`         VARCHAR(80)   Nama tampilan
  `is_connected`         BOOLEAN       Status koneksi terakhir
  `joined_at`            TIMESTAMPTZ   Waktu bergabung
  `last_seen_at`         TIMESTAMPTZ   Aktivitas terakhir

Catatan:

-   UNIQUE (`room_id`, `auth_user_id`) agar satu sesi browser idempoten
    saat join ulang, tetapi tetap boleh mengikuti room lain.
-   UNIQUE index pada (`room_id`, `lower(display_name)`) mencegah nama
    tampilan duplikat dalam satu room.
-   `auth_user_id` wajib diisi saat join dan boleh menjadi NULL hanya
    untuk data historis setelah user anonymous dibersihkan. Peserta
    tidak dapat menulis tabel ini langsung dan harus melalui RPC
    `join-room`.
-   Token sesi **tidak** disimpan di tabel ini. Hash-nya berada pada
    `participant_sessions` (§15.17) yang tidak dapat dibaca client.

## 15.4 `teams`

Menyimpan tim dalam room.

  Kolom          Tipe          Keterangan
  -------------- ------------- -----------------------------
  `id`           UUID          PK
  `room_id`      UUID          FK ke `rooms.id`
  `team_name`    VARCHAR(80)   Nama tim
  `team_code`    VARCHAR(12)   Kode internal tim, opsional
  `created_at`   TIMESTAMPTZ   Waktu pembuatan

## 15.5 `team_members`

Tabel penghubung peserta dengan tim sekaligus menyimpan status
perwakilan.

  Kolom                 Tipe          Keterangan
  --------------------- ------------- -------------------------
  `id`                  UUID          PK
  `room_id`             UUID          FK ke `rooms.id`; wajib sama dengan room tim dan peserta
  `team_id`             UUID          FK ke `teams.id`
  `participant_id`      UUID          FK ke `participants.id`
  `is_representative`   BOOLEAN       Penanda perwakilan tim
  `joined_at`           TIMESTAMPTZ   Waktu masuk tim

Catatan integritas:

-   `room_id` didenormalisasi secara terkontrol agar composite FK dapat
    memastikan tim dan peserta benar-benar berasal dari room yang sama:
    FK (`team_id`, `room_id`) → `teams(id, room_id)` dan
    (`participant_id`, `room_id`) → `participants(id, room_id)`.
-   UNIQUE (`participant_id`) menjaga satu peserta hanya pada satu tim.
-   Partial unique index pada (`team_id`) `WHERE is_representative`
    memastikan maksimal satu perwakilan aktif per tim.
-   Semua perubahan dilakukan moderator melalui RPC, bukan DML langsung.

## 15.6 `categories`

Menyimpan kategori materi administrasi.

  Kolom           Tipe           Keterangan
  --------------- -------------- -----------------
  `id`            UUID           PK
  `name`          VARCHAR(100)   Nama kategori
  `description`   TEXT           Deskripsi
  `is_active`     BOOLEAN        Status aktif; kategori arsip tidak dipakai
  `created_at`    TIMESTAMPTZ    Waktu pembuatan
  `updated_at`    TIMESTAMPTZ    Waktu pembaruan

Contoh kategori: surat-menyurat, proposal, LPJ, notulensi,
kesekretariatan, keuangan, SOP, dan tata kelola organisasi.

## 15.7 `questions`

Menyimpan konten pertanyaan yang dapat ditampilkan kepada peserta.

  -----------------------------------------------------------------------
  Kolom                   Tipe                    Keterangan
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    PK

  `category_id`           UUID                    FK ke `categories.id`

  `question_text`         TEXT                    Isi pertanyaan

  `question_type`         ENUM                    `multiple_choice`,
                                                  `true_false`, `essay`,
                                                  `case_study`

  `difficulty_level`      SMALLINT                Level 1--4

  `base_points`           INT                     Poin dasar sekaligus nilai maksimum

  `is_active`             BOOLEAN                 Status aktif

  `created_by`            UUID                    FK ke `profiles.id`

  `created_at`            TIMESTAMPTZ             Waktu pembuatan

  `updated_at`            TIMESTAMPTZ             Waktu pembaruan
  -----------------------------------------------------------------------

Catatan: `explanation`, `source_reference`, dan `rubric` **tidak lagi**
disimpan di tabel ini. Ketiganya dipindahkan ke `question_answer_keys`
(§15.9) agar tidak dapat terbaca peserta melalui SELECT biasa. Peserta
tidak memiliki akses SELECT langsung ke `questions`; soal dikirim lewat
RPC `get_my_question` setelah ditugaskan.

## 15.8 `question_options`

Menyimpan opsi jawaban untuk pertanyaan pilihan ganda.

  Kolom            Tipe         Keterangan
  ---------------- ------------ ----------------------
  `id`             UUID         PK
  `question_id`    UUID         FK ke `questions.id`
  `option_label`   VARCHAR(5)   Label A/B/C/D
  `option_text`    TEXT         Isi opsi
  `sort_order`     SMALLINT     Urutan tampilan

Kunci jawaban tidak disimpan pada tabel ini agar data opsi yang dapat
dibaca peserta tidak sekaligus membocorkan jawaban benar.

## 15.9 `question_answer_keys`

Menyimpan kunci jawaban dalam tabel privat.

  Kolom             Tipe          Keterangan
  ----------------- ------------- -----------------------------------
  `question_id`       UUID          PK sekaligus FK ke `questions.id`
  `answer_data`       JSONB         Kunci jawaban sesuai tipe soal
  `explanation`       TEXT          Penjelasan jawaban untuk tahap review
  `source_reference`  TEXT          Referensi SOP/dokumen sumber
  `rubric`            JSONB         Rubrik penilaian esai/studi kasus
  `grading_notes`     TEXT          Catatan penilaian internal
  `updated_at`        TIMESTAMPTZ   Waktu pembaruan

Tabel ini hanya boleh diakses oleh backend dan role yang berwenang.
Tidak ada policy SELECT untuk peserta maupun moderator melalui client;
data dibaca melalui RPC `get-review-round` pada tahap review. Dengan
demikian kunci, penjelasan, rubrik, dan catatan penilaian tidak pernah
bocor sebelum waktunya.

## 15.10 `rounds`

Menyimpan ronde permainan.

  Kolom                    Tipe          Keterangan
  ------------------------ ------------- ------------------------------------------------
  `id`                     UUID          PK
  `room_id`                UUID          FK ke `rooms.id`
  `round_number`           INT           Nomor ronde
  `status`                 ENUM          `selecting`, `answering`, `review`, `finished`
  `selection_started_at`   TIMESTAMPTZ   Awal pemilihan level
  `started_at`             TIMESTAMPTZ   Awal timer pengerjaan
  `ends_at`                TIMESTAMPTZ   Batas waktu server
  `paused_at`              TIMESTAMPTZ   Waktu jeda aktif, NULL jika tidak dijeda
  `total_paused_ms`        BIGINT        Akumulasi durasi jeda, default 0
  `review_started_at`      TIMESTAMPTZ   Awal pembahasan
  `finished_at`            TIMESTAMPTZ   Waktu ronde selesai

Catatan: `ends_at` selalu menjadi satu-satunya sumber kebenaran waktu.
Saat resume, `ends_at` digeser sebesar durasi jeda sehingga sisa waktu
tidak berubah. UNIQUE (`room_id`, `round_number`) mencegah nomor ronde
ganda.

## 15.11 `team_rounds`

Menyimpan status partisipasi dan pilihan tingkat kesulitan setiap tim
pada setiap ronde.

  Kolom              Tipe          Keterangan
  ------------------ ------------- --------------------------------------------------
  `id`               UUID          PK
  `room_id`          UUID          FK ke `rooms.id`; harus sama dengan room ronde/tim
  `round_id`         UUID          FK ke `rounds.id`
  `team_id`          UUID          FK ke `teams.id`
  `selected_level`   SMALLINT      Level 1--4, NULL jika tim dilewati
  `status`           ENUM          `selecting`, `answering`, `submitted`, `timeout`, `skipped`
  `selected_at`      TIMESTAMPTZ   Waktu memilih level
  `submitted_at`     TIMESTAMPTZ   Waktu mengirim jawaban
  `created_at`       TIMESTAMPTZ   Waktu pembuatan

Catatan: `room_id` memungkinkan composite FK ke `rounds(id, room_id)` dan
`teams(id, room_id)` sehingga tim dan ronde dijamin satu room. UNIQUE
(`round_id`, `team_id`) mencegah entri ganda. Tim `skipped` tidak
memperoleh soal dan skornya 0.

## 15.12 `round_questions`

Menghubungkan pengerjaan tim dengan pertanyaan yang diterima.

  Kolom             Tipe          Keterangan
  ----------------- ------------- -----------------------------------
  `id`              UUID          PK
  `round_id`        UUID          FK ke `rounds.id`; denormalisasi untuk constraint lintas tim
  `team_round_id`   UUID          FK ke `team_rounds.id`
  `question_id`     UUID          FK ke `questions.id`
  `sequence`        INT           Urutan soal; bernilai 1 untuk MVP
  `max_points`      INT           Snapshot `questions.base_points` saat distribusi
  `assigned_at`     TIMESTAMPTZ   Waktu distribusi

Constraint penting:

-   UNIQUE (`round_id`, `question_id`) menjamin satu soal hanya diberikan
    kepada satu tim dalam satu ronde.
-   UNIQUE (`team_round_id`, `sequence`) menjamin satu slot soal per tim
    pada MVP.
-   UNIQUE (`team_round_id`, `question_id`) mencegah duplikasi dalam satu
    tim.
-   `max_points` adalah snapshot `questions.base_points` saat distribusi,
    sehingga perubahan poin soal di kemudian hari tidak mengubah
    riwayat ronde yang sudah berjalan.
-   Riwayat lintas ronde dijaga oleh `team_question_history` (§15.16),
    bukan oleh tabel ini.

## 15.13 `answers`

Menyimpan jawaban final dari setiap tim.

  -----------------------------------------------------------------------
  Kolom                   Tipe                    Keterangan
  ----------------------- ----------------------- -----------------------
  `id`                    UUID                    PK

  `team_round_id`         UUID                    FK ke `team_rounds.id`,
                                                  UNIQUE

  `submitted_by`          UUID                    FK ke `participants.id`

  `answer_data`           JSONB                   Jawaban sesuai tipe
                                                  soal

  `max_points`            INT                     Nilai maksimum
                                                  (snapshot
                                                  `round_questions.max_points`)

  `is_correct`            BOOLEAN                 Hasil otomatis,
                                                  nullable untuk
                                                  penilaian manual

  `score_awarded`         INT                     Nilai yang diberikan,
                                                  nullable sebelum dinilai

  `grading_status`        ENUM                    `pending`,
                                                  `auto_graded`,
                                                  `manually_graded`

  `feedback`              TEXT                    Umpan balik moderator

  `graded_by`             UUID                    FK ke `profiles.id`,
                                                  nullable

  `submitted_at`          TIMESTAMPTZ             Waktu pengiriman

  `graded_at`             TIMESTAMPTZ             Waktu penilaian
  -----------------------------------------------------------------------

Catatan: `score_awarded` wajib NULL selama `grading_status = 'pending'`
dan wajib terisi setelah `auto_graded`/`manually_graded`. Nilainya tidak
boleh melebihi `max_points` dan tidak boleh negatif. UNIQUE
(`team_round_id`) menjamin satu jawaban final per tim per ronde.

## 15.14 `scores`

Mencatat perolehan skor tim per ronde.

  Kolom            Tipe          Keterangan
  ---------------- ------------- ----------------------
  `id`             UUID          PK
  `room_id`        UUID          FK ke `rooms.id`
  `team_id`        UUID          FK ke `teams.id`
  `round_id`       UUID          FK ke `rounds.id`
  `base_points`    INT           Poin hasil penilaian
  `bonus_points`   INT           Bonus, default 0
  `total_points`   INT           Generated column: `base_points + bonus_points`
  `max_points`     INT           Nilai maksimum ronde untuk tim
  `graded_at`      TIMESTAMPTZ   Waktu skor difinalisasi, NULL jika masih provisional
  `created_at`     TIMESTAMPTZ   Waktu pencatatan

Untuk MVP, bonus poin tetap 0. UNIQUE (`team_id`, `round_id`) membatasi
satu catatan skor per tim per ronde. `total_points` dihitung database,
bukan klien. Skor dianggap final ketika `graded_at` terisi, yaitu setelah
seluruh jawaban ronde dinilai atau timeout.

## 15.15 `room_events` (Opsional)

Menyimpan riwayat tindakan penting dalam room untuk audit dan pemulihan.

  Kolom                    Tipe          Keterangan
  ------------------------ ------------- -----------------------------------
  `id`                     BIGINT        PK identity (append-only)
  `room_id`                UUID          FK ke `rooms.id`
  `actor_profile_id`       UUID          FK ke `profiles.id`, nullable
  `actor_participant_id`   UUID          FK ke `participants.id`, nullable
  `event_type`             VARCHAR(80)   Jenis tindakan
  `payload`                JSONB         Detail kejadian
  `created_at`             TIMESTAMPTZ   Waktu kejadian

Contoh event: room dibuat, peserta bergabung, tim diubah, ronde dimulai,
timer dijeda, jawaban dikirim, nilai diberikan, dan room diakhiri.

Tabel ini bukan lagi opsional untuk MVP karena dipakai sebagai jejak
audit perubahan nilai, pergantian perwakilan, dan aksi moderator.

## 15.16 `team_question_history`

Mencatat setiap soal yang pernah diberikan kepada sebuah tim dalam
sebuah room. Tabel ini membuat aturan "soal tidak boleh berulang untuk
tim yang sama" dapat divalidasi secara deklaratif dan atomik.

  Kolom           Tipe          Keterangan
  --------------- ------------- -----------------------------------
  `id`            UUID          PK
  `room_id`       UUID          FK ke `rooms.id`
  `team_id`       UUID          FK ke `teams.id`
  `round_id`      UUID          FK ke `rounds.id`
  `question_id`   UUID          FK ke `questions.id`
  `assigned_at`   TIMESTAMPTZ   Waktu distribusi

Constraint:

-   UNIQUE (`room_id`, `team_id`, `question_id`) — soal tidak boleh
    diberikan dua kali kepada tim yang sama dalam satu room.
-   UNIQUE (`round_id`, `team_id`) — satu soal per tim per ronde pada
    MVP.
-   UNIQUE (`round_id`, `question_id`) — soal tidak boleh dipakai dua
    tim dalam ronde yang sama.

Baris ditulis dalam transaksi distribusi soal yang sama dengan
`round_questions`; jika salah satu insert gagal, seluruh distribusi
dibatalkan.

## 15.17 `participant_sessions`

Menyimpan hash token sesi peserta secara terpisah agar tidak pernah ikut
terbaca pada SELECT maupun Realtime `participants`.

  Kolom            Tipe          Keterangan
  --------------- ------------- -----------------------------------
  `participant_id` UUID          PK sekaligus FK ke `participants.id`
  `token_hash`     TEXT          Hash SHA-256 token sesi, bukan token mentah
  `created_at`     TIMESTAMPTZ   Waktu pembuatan
  `last_seen_at`   TIMESTAMPTZ   Aktivitas terakhir

Tabel ini tidak memiliki policy SELECT untuk client. Hanya RPC
`join-room`/`touch-session` dan service role yang boleh mengaksesnya.
Dengan pemisahan ini, `participants` aman dipublikasikan ke Realtime
untuk memperbarui daftar peserta di lobby.

------------------------------------------------------------------------

# 16. Relasi Antarentitas

  ------------------------------------------------------------------------------
  Entitas A         Relasi            Entitas B                Keterangan
  ----------------- ----------------- ------------------------ -----------------
  `profiles`        1 : N             `rooms`                  Satu moderator
                                                               dapat membuat
                                                               banyak room

  `rooms`           1 : N             `participants`           Satu room
                                                               memiliki banyak
                                                               peserta

  `rooms`           1 : N             `teams`                  Satu room
                                                               memiliki banyak
                                                               tim

  `rooms`           1 : N             `rounds`                 Satu room
                                                               memiliki banyak
                                                               ronde

  `teams`           1 : N             `team_members`           Satu tim memiliki
                                                               banyak anggota

  `participants`    1 : 0..1          `team_members`           Peserta maksimal
                                                               berada pada satu
                                                               tim dalam room
                                                               yang sama

  `categories`      1 : N             `questions`              Satu kategori
                                                               memiliki banyak
                                                               pertanyaan

  `questions`       1 : N             `question_options`       Pertanyaan dapat
                                                               memiliki banyak
                                                               opsi

  `questions`       1 : 0..1          `question_answer_keys`   Satu pertanyaan
                                                               memiliki satu
                                                               kunci jawaban
                                                               privat

  `rounds`          1 : N             `team_rounds`            Satu ronde
                                                               memiliki
                                                               pengerjaan dari
                                                               banyak tim

  `teams`           1 : N             `team_rounds`            Satu tim
                                                               mengikuti banyak
                                                               ronde

  `team_rounds`     1 : N             `round_questions`        Satu pengerjaan
                                                               tim memiliki satu
                                                               soal pada MVP

  `questions`       1 : N             `round_questions`        Satu pertanyaan
                                                               dapat digunakan
                                                               pada banyak
                                                               penugasan

  `team_rounds`     1 : 0..1          `answers`                Satu pengerjaan
                                                               tim memiliki
                                                               maksimal satu
                                                               jawaban final

  `teams`           1 : N             `scores`                 Satu tim memiliki
                                                               catatan skor per
                                                               ronde

  `rounds`          1 : N             `scores`                 Satu ronde
                                                               menghasilkan
                                                               catatan skor
                                                               untuk tim
  ------------------------------------------------------------------------------

Relasi tambahan v1.1:

-   `participants` 1 : 0..1 `participant_sessions` (data token privat).
-   `rooms` 1 : N `team_question_history`; `teams` 1 : N; `rounds` 1 : N;
    `questions` 1 : N.
-   `rounds` 1 : N `round_questions` melalui `round_id` (denormalisasi
    terkontrol untuk constraint lintas tim).
-   `team_members.room_id` dan `team_rounds.room_id` menghubungkan
    peserta/tim/ronde pada room yang sama melalui composite foreign key.
-   `auth.users` 1 : N `participants`; satu user anonymous boleh
    mengikuti beberapa room, tetapi hanya satu peserta per room.

------------------------------------------------------------------------

# 17. ERD --- Mermaid

Diagram pada §17.0 dipertahankan sebagai referensi v1.0. Diagram yang
mencerminkan skema final v1.1 ada pada §17.1.

## 17.0 Diagram v1.0 (referensi)

Diagram berikut menggambarkan entitas utama dan relasi database ADMIN
QUEST.

``` mermaid
erDiagram
    PROFILES ||--o{ ROOMS : hosts
    ROOMS ||--o{ PARTICIPANTS : contains
    ROOMS ||--o{ TEAMS : has
    ROOMS ||--o{ ROUNDS : runs

    TEAMS ||--o{ TEAM_MEMBERS : has
    PARTICIPANTS ||--o| TEAM_MEMBERS : assigned_to

    CATEGORIES ||--o{ QUESTIONS : groups
    PROFILES ||--o{ QUESTIONS : creates
    QUESTIONS ||--o{ QUESTION_OPTIONS : has
    QUESTIONS ||--o| QUESTION_ANSWER_KEYS : secures

    ROUNDS ||--o{ TEAM_ROUNDS : includes
    TEAMS ||--o{ TEAM_ROUNDS : participates

    TEAM_ROUNDS ||--o{ ROUND_QUESTIONS : receives
    QUESTIONS ||--o{ ROUND_QUESTIONS : assigned_as

    TEAM_ROUNDS ||--o| ANSWERS : receives
    PARTICIPANTS ||--o{ ANSWERS : submits
    PROFILES ||--o{ ANSWERS : grades

    TEAMS ||--o{ SCORES : earns
    ROUNDS ||--o{ SCORES : records

    ROOMS ||--o{ ROOM_EVENTS : logs
    PROFILES ||--o{ ROOM_EVENTS : performs
    PARTICIPANTS ||--o{ ROOM_EVENTS : performs

    PROFILES {
        uuid id PK
        varchar full_name
        varchar role
        timestamptz created_at
    }

    ROOMS {
        uuid id PK
        varchar room_code UK
        varchar room_name
        uuid host_id FK
        varchar status
        int max_teams
        int question_duration_seconds
        int current_round_number
        timestamptz created_at
        timestamptz finished_at
    }

    PARTICIPANTS {
        uuid id PK
        uuid room_id FK
        varchar display_name
        text session_token_hash
        boolean is_connected
        timestamptz joined_at
        timestamptz last_seen_at
    }

    TEAMS {
        uuid id PK
        uuid room_id FK
        varchar team_name
        varchar team_code
        timestamptz created_at
    }

    TEAM_MEMBERS {
        uuid id PK
        uuid team_id FK
        uuid participant_id FK
        boolean is_representative
        timestamptz joined_at
    }

    CATEGORIES {
        uuid id PK
        varchar name
        text description
        timestamptz created_at
    }

    QUESTIONS {
        uuid id PK
        uuid category_id FK
        text question_text
        varchar question_type
        smallint difficulty_level
        int base_points
        text explanation
        text source_reference
        jsonb rubric
        boolean is_active
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    QUESTION_OPTIONS {
        uuid id PK
        uuid question_id FK
        varchar option_label
        text option_text
        smallint sort_order
    }

    QUESTION_ANSWER_KEYS {
        uuid question_id PK, FK
        jsonb answer_data
        text grading_notes
        timestamptz updated_at
    }

    ROUNDS {
        uuid id PK
        uuid room_id FK
        int round_number
        varchar status
        timestamptz selection_started_at
        timestamptz started_at
        timestamptz ends_at
        timestamptz review_started_at
        timestamptz finished_at
    }

    TEAM_ROUNDS {
        uuid id PK
        uuid round_id FK
        uuid team_id FK
        smallint selected_level
        varchar status
        timestamptz selected_at
        timestamptz submitted_at
        timestamptz created_at
    }

    ROUND_QUESTIONS {
        uuid id PK
        uuid team_round_id FK
        uuid question_id FK
        int sequence
        timestamptz assigned_at
    }

    ANSWERS {
        uuid id PK
        uuid team_round_id FK
        uuid submitted_by FK
        jsonb answer_data
        boolean is_correct
        int score_awarded
        text feedback
        uuid graded_by FK
        timestamptz submitted_at
        timestamptz graded_at
    }

    SCORES {
        uuid id PK
        uuid team_id FK
        uuid round_id FK
        int base_points
        int bonus_points
        int total_points
        timestamptz created_at
    }

    ROOM_EVENTS {
        uuid id PK
        uuid room_id FK
        uuid actor_profile_id FK
        uuid actor_participant_id FK
        varchar event_type
        jsonb payload
        timestamptz created_at
    }
```

## 17.1 Diagram v1.1 (final)

``` mermaid
erDiagram
    PROFILES ||--o{ ROOMS : hosts
    PROFILES ||--o{ QUESTIONS : creates
    PROFILES ||--o{ ANSWERS : grades
    PROFILES ||--o{ ROOM_EVENTS : performs

    ROOMS ||--o{ PARTICIPANTS : contains
    ROOMS ||--o{ TEAMS : has
    ROOMS ||--o{ ROUNDS : runs
    ROOMS ||--o{ ROOM_EVENTS : logs
    ROOMS ||--o{ TEAM_QUESTION_HISTORY : records

    TEAMS ||--o{ TEAM_MEMBERS : has
    PARTICIPANTS ||--o| TEAM_MEMBERS : assigned_to
    PARTICIPANTS ||--o| PARTICIPANT_SESSIONS : has

    CATEGORIES ||--o{ QUESTIONS : groups
    QUESTIONS ||--o{ QUESTION_OPTIONS : has
    QUESTIONS ||--o| QUESTION_ANSWER_KEYS : secures

    ROUNDS ||--o{ TEAM_ROUNDS : includes
    TEAMS ||--o{ TEAM_ROUNDS : participates

    ROUNDS ||--o{ ROUND_QUESTIONS : assigns
    TEAM_ROUNDS ||--o{ ROUND_QUESTIONS : receives
    QUESTIONS ||--o{ ROUND_QUESTIONS : assigned_as

    TEAMS ||--o{ TEAM_QUESTION_HISTORY : has
    ROUNDS ||--o{ TEAM_QUESTION_HISTORY : records
    QUESTIONS ||--o{ TEAM_QUESTION_HISTORY : used_as

    TEAM_ROUNDS ||--o| ANSWERS : receives
    PARTICIPANTS ||--o{ ANSWERS : submits

    TEAMS ||--o{ SCORES : earns
    ROUNDS ||--o{ SCORES : records

    PROFILES {
        uuid id PK
        varchar full_name
        varchar role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    ROOMS {
        uuid id PK
        varchar room_code UK
        varchar room_name
        uuid host_id FK
        varchar status
        int max_teams
        int question_duration_seconds
        int current_round_number
        timestamptz expires_at
        timestamptz created_at
        timestamptz updated_at
        timestamptz finished_at
    }

    PARTICIPANTS {
        uuid id PK
        uuid room_id FK
        uuid auth_user_id FK
        varchar display_name
        boolean is_connected
        timestamptz joined_at
        timestamptz last_seen_at
    }

    PARTICIPANT_SESSIONS {
        uuid participant_id PK
        text token_hash
        timestamptz created_at
        timestamptz last_seen_at
    }

    TEAMS {
        uuid id PK
        uuid room_id FK
        varchar team_name
        varchar team_code
        timestamptz created_at
    }

    TEAM_MEMBERS {
        uuid id PK
        uuid room_id FK
        uuid team_id FK
        uuid participant_id FK
        boolean is_representative
        timestamptz joined_at
    }

    CATEGORIES {
        uuid id PK
        varchar name
        text description
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    QUESTIONS {
        uuid id PK
        uuid category_id FK
        text question_text
        varchar question_type
        smallint difficulty_level
        int base_points
        boolean is_active
        uuid created_by FK
        timestamptz created_at
        timestamptz updated_at
    }

    QUESTION_OPTIONS {
        uuid id PK
        uuid question_id FK
        varchar option_label
        text option_text
        smallint sort_order
    }

    QUESTION_ANSWER_KEYS {
        uuid question_id PK
        jsonb answer_data
        text explanation
        text source_reference
        jsonb rubric
        text grading_notes
        timestamptz updated_at
    }

    ROUNDS {
        uuid id PK
        uuid room_id FK
        int round_number
        varchar status
        timestamptz selection_started_at
        timestamptz started_at
        timestamptz ends_at
        timestamptz paused_at
        bigint total_paused_ms
        timestamptz review_started_at
        timestamptz finished_at
    }

    TEAM_ROUNDS {
        uuid id PK
        uuid room_id FK
        uuid round_id FK
        uuid team_id FK
        smallint selected_level
        varchar status
        timestamptz selected_at
        timestamptz submitted_at
        timestamptz created_at
    }

    ROUND_QUESTIONS {
        uuid id PK
        uuid round_id FK
        uuid team_round_id FK
        uuid question_id FK
        int sequence
        int max_points
        timestamptz assigned_at
    }

    TEAM_QUESTION_HISTORY {
        uuid id PK
        uuid room_id FK
        uuid team_id FK
        uuid round_id FK
        uuid question_id FK
        timestamptz assigned_at
    }

    ANSWERS {
        uuid id PK
        uuid team_round_id FK
        uuid submitted_by FK
        jsonb answer_data
        int max_points
        boolean is_correct
        int score_awarded
        varchar grading_status
        text feedback
        uuid graded_by FK
        timestamptz submitted_at
        timestamptz graded_at
    }

    SCORES {
        uuid id PK
        uuid room_id FK
        uuid team_id FK
        uuid round_id FK
        int base_points
        int bonus_points
        int total_points
        int max_points
        timestamptz graded_at
        timestamptz created_at
    }

    ROOM_EVENTS {
        bigint id PK
        uuid room_id FK
        uuid actor_profile_id FK
        uuid actor_participant_id FK
        varchar event_type
        jsonb payload
        timestamptz created_at
    }
```

------------------------------------------------------------------------

# 18. Constraint, Index, dan Aturan Integritas

Constraint yang direkomendasikan:

  ------------------------------------------------------------------------
  Tabel                               Constraint
  ----------------------------------- ------------------------------------
  `rooms`                             `room_code` UNIQUE

  `rooms`                             `question_duration_seconds > 0`

  `teams`                             UNIQUE (`room_id`, `team_name`)

  `team_members`                      UNIQUE (`participant_id`) jika satu
                                      peserta hanya boleh berada di satu
                                      tim sepanjang room

  `team_members`                      Maksimal satu perwakilan aktif per
                                      tim; gunakan partial unique index

  `team_rounds`                       UNIQUE (`round_id`, `team_id`)

  `team_rounds`                       `selected_level BETWEEN 1 AND 4`

  `rounds`                            UNIQUE (`room_id`, `round_number`)

  `round_questions`                   UNIQUE (`team_round_id`, `sequence`)

  `round_questions`                   UNIQUE (`team_round_id`,
                                      `question_id`)

  `answers`                           UNIQUE (`team_round_id`)

  `scores`                            UNIQUE (`team_id`, `round_id`)

  `questions`                         `difficulty_level BETWEEN 1 AND 4`

  `questions`                         `base_points >= 0`

  `scores`                            `base_points >= 0`,
                                      `bonus_points >= 0`,
                                      `total_points >= 0`
  ------------------------------------------------------------------------

Catatan implementasi:

-   Constraint keanggotaan satu tim per room perlu dirancang dengan
    mempertimbangkan bahwa `participant_id` mengarah ke peserta yang
    sudah memiliki `room_id`. Untuk integritas penuh, validasi
    kesesuaian `team_id.room_id` dengan `participant_id.room_id`
    dilakukan melalui trigger atau fungsi transaksi.
-   Partial unique index dapat digunakan untuk memastikan hanya satu
    anggota tim yang berstatus perwakilan pada satu waktu.
-   Aturan satu pertanyaan unik untuk tim dalam seluruh room memerlukan
    pemeriksaan lintas `round_questions`, `team_rounds`, dan `rounds`.
    Implementasikan melalui fungsi distribusi soal yang berjalan secara
    atomik, atau buat tabel riwayat penugasan khusus.
-   Gunakan indeks pada seluruh foreign key yang sering dipakai untuk
    join.
-   Indeks tambahan yang disarankan: `rooms(room_code)`,
    `participants(room_id)`, `teams(room_id)`,
    `rounds(room_id, round_number)`, `team_rounds(round_id, team_id)`,
    dan `scores(team_id, round_id)`.

## 18.1 Constraint Tambahan v1.1

Constraint berikut menggantikan catatan trigger pada v1.0. Sebagian
besar dapat dinyatakan secara deklaratif sehingga tidak bergantung pada
disiplin kode aplikasi.

  Tabel                         Constraint
  ----------------------------- ----------------------------------------------
  `participants`                UNIQUE (`room_id`, `auth_user_id`)
  `participant_sessions`        PK/FK (`participant_id`) → `participants.id`
  `participants`                UNIQUE (`id`, `room_id`) — untuk composite FK
  `participants`                UNIQUE index (`room_id`, `lower(display_name)`)
  `teams`                       UNIQUE (`id`, `room_id`) — untuk composite FK
  `team_members`                UNIQUE (`participant_id`)
  `team_members`                FK (`team_id`, `room_id`) → `teams(id, room_id)`
  `team_members`                FK (`participant_id`, `room_id`) → `participants(id, room_id)`
  `team_members`                Partial UNIQUE (`team_id`) WHERE `is_representative`
  `rounds`                      UNIQUE (`room_id`, `round_number`)
  `rounds`                      UNIQUE (`id`, `room_id`) — untuk composite FK
  `team_rounds`                 UNIQUE (`round_id`, `team_id`)
  `team_rounds`                 FK (`round_id`, `room_id`) → `rounds(id, room_id)`
  `team_rounds`                 FK (`team_id`, `room_id`) → `teams(id, room_id)`
  `team_rounds`                 `selected_level IS NULL OR selected_level BETWEEN 1 AND 4`
  `round_questions`             UNIQUE (`team_round_id`, `sequence`)
  `round_questions`             UNIQUE (`team_round_id`, `question_id`)
  `round_questions`             UNIQUE (`round_id`, `question_id`)
  `round_questions`             FK (`team_round_id`, `round_id`) → `team_rounds(id, round_id)`
  `team_question_history`       UNIQUE (`room_id`, `team_id`, `question_id`)
  `team_question_history`       UNIQUE (`round_id`, `team_id`)
  `team_question_history`       UNIQUE (`round_id`, `question_id`)
  `answers`                     UNIQUE (`team_round_id`)
  `answers`                     `max_points >= 0`
  `answers`                     `score_awarded IS NULL OR score_awarded BETWEEN 0 AND max_points`
  `scores`                      UNIQUE (`team_id`, `round_id`)
  `scores`                      `base_points >= 0`, `bonus_points >= 0`, `max_points >= 0`
  `scores`                      `total_points` generated always as (`base_points + bonus_points`) stored
  `questions`                   `difficulty_level BETWEEN 1 AND 4`
  `questions`                   `base_points >= 0`
  `rooms`                       `question_duration_seconds BETWEEN 10 AND 3600`
  `rooms`                       `max_teams BETWEEN 2 AND 20`
  `rooms`                       `room_code ~ '^[A-HJ-NP-Z2-9]{6}$'`

Catatan:

-   Composite FK menghapus kebutuhan trigger untuk memastikan peserta,
    tim, dan ronde berasal dari room yang sama.
-   `team_members` tetap memakai UNIQUE (`participant_id`) karena
    `participant_id` sudah unik per room; satu baris peserta hanya boleh
    berada di satu tim.
-   Ketersediaan soal tidak dapat dijamin hanya dengan constraint;
    validasi dilakukan di transaksi distribusi (§26.2).
-   Semua foreign key memiliki index eksplisit, kecuali yang sudah
    tercakup index unik.

------------------------------------------------------------------------

# 19. Keamanan Database dan RLS

Kebijakan keamanan yang disarankan:

1.  `profiles`: pengguna hanya dapat membaca profil yang diperlukan dan
    mengubah profilnya sendiri; perubahan role hanya oleh Super Admin
    melalui backend.
2.  `rooms`: moderator hanya dapat mengelola room yang menjadi tanggung
    jawabnya.
3.  `participants`: peserta hanya dapat membaca informasi peserta dalam
    room yang sedang diikutinya sesuai kebutuhan UI.
4.  `teams` dan `team_members`: perubahan dilakukan moderator atau
    fungsi backend yang berwenang.
5.  `questions`: peserta hanya menerima data pertanyaan yang memang
    ditugaskan kepada timnya.
6.  `question_answer_keys`: tidak ada akses langsung untuk peserta;
    akses melalui backend pada tahap review.
7.  `answers`: peserta hanya dapat mengirim jawaban untuk timnya jika ia
    perwakilan dan ronde masih menerima jawaban.
8.  `scores`: peserta hanya dapat membaca skor; penulisan hanya melalui
    backend.
9.  `room_events`: pembacaan dibatasi untuk moderator dan admin yang
    berwenang.

**Penting:** RLS membatasi akses baris, bukan menyembunyikan kolom
tertentu secara otomatis. Karena itu, kunci jawaban disimpan di tabel
privat terpisah dan tidak boleh dibuka melalui query client peserta.

## 19.1 Strategi RLS v1.1

### Identitas

-   **Staf** (Super Admin/Moderator) login dengan Supabase Auth dan
    memiliki baris `profiles`. Peran dibaca dari `profiles.role`, bukan
    dari metadata yang dapat diubah pengguna.
-   **Peserta** login anonim (`signInAnonymously`) sehingga memiliki
    `auth.uid()`, lalu memanggil RPC `join-room`. Tidak ada baris
    `profiles` untuk peserta.
-   Helper `public.is_staff()` mengembalikan `true` bila `auth.uid()`
    memiliki profil aktif. Ini membedakan staf dari peserta anonim yang
    sama-sama ber-role PostgreSQL `authenticated`.

### Prinsip policy

1.  Semua tabel permainan memasang `ENABLE ROW LEVEL SECURITY`.
2.  Tidak ada policy INSERT/UPDATE/DELETE untuk peserta. Seluruh mutasi
    melalui RPC `SECURITY DEFINER` yang memvalidasi hak akses.
3.  Policy SELECT peserta dibatasi pada room yang diikuti dan, untuk
    `answers`, pada tim sendiri sampai ronde masuk `review`.
4.  `question_answer_keys` dan `participant_sessions` tidak memiliki
    policy SELECT sama sekali; hanya service role dan fungsi
    `SECURITY DEFINER` yang dapat membacanya.
5.  `questions` dan `question_options` tidak dapat dibaca peserta
    langsung; soal dikirim melalui RPC.
6.  `room_events` hanya dapat dibaca staf yang berwenang atas room.
7.  Realtime memakai token pengguna, sehingga policy SELECT yang sama
    berlaku pada `postgres_changes`.

### Matriks akses baca

  Tabel                         Staf host/admin   Peserta
  ----------------------------- ----------------- ------------------------------
  `profiles`                    ya (terbatas)     tidak
  `categories`                  ya                tidak
  `questions`                   ya                tidak (via RPC)
  `question_options`            ya                tidak (via RPC)
  `question_answer_keys`        tidak (via RPC)   tidak (via RPC)
  `rooms`                       ya                room sendiri
  `participants`                ya                peserta di room sendiri
  `participant_sessions`        tidak             tidak
  `teams`                       ya                room sendiri
  `team_members`                ya                room sendiri
  `rounds`                      ya                room sendiri
  `team_rounds`                 ya                tim sendiri
  `round_questions`             ya                tim sendiri (via RPC)
  `answers`                     ya                tim sendiri; tim lain saat review
  `scores`                      ya                room sendiri
  `team_question_history`       ya                tidak
  `room_events`                 ya                tidak

Contoh policy SQL ada pada §24.

------------------------------------------------------------------------

# 20. Operasi Backend Utama

Operasi berikut direkomendasikan sebagai Supabase Edge Functions atau
PostgreSQL RPC yang aman:

  -----------------------------------------------------------------------
  Operasi                             Tanggung jawab
  ----------------------------------- -----------------------------------
  `create-room`                       Membuat room dan kode unik

  `join-room`                         Memvalidasi kode dan membuat sesi
                                      peserta

  `touch-session`                     Memperbarui status koneksi dan
                                      aktivitas peserta

  `assign-team`                       Menambahkan peserta ke tim

  `create-team` / `delete-team`       Membuat atau menghapus tim saat
                                      room masih waiting

  `remove-team-member`                Mengeluarkan peserta dari tim
                                      saat room masih waiting

  `set-representative`                Menetapkan perwakilan tim

  `start-round`                       Membuat ronde dan entri pengerjaan
                                      tim

  `select-difficulty`                 Menyimpan pilihan level tim

  `distribute-questions`              Memilih dan menetapkan soal unik
                                      sesuai level

  `check-question-availability`       Uji kering ketersediaan soal per
                                      level tanpa menulis data

  `start-answering`                   Membuka timer berdasarkan waktu
                                      server

  `open-review`                       Mempercepat pembahasan dan
                                      menutup tim yang belum selesai

  `submit-answer`                     Memvalidasi dan menyimpan jawaban
                                      final

  `grade-answer`                      Menyimpan penilaian manual
                                      moderator

  `finish-round`                      Mengunci ronde dan menyelesaikan
                                      penilaian

  `calculate-score`                   Menghitung serta mencatat skor tim

  `get-leaderboard`                   Mengambil peringkat tim

  `pause-room` / `resume-room`        Mengelola jeda dan pemulihan
                                      permainan

  `get-room-state`                    Mengambil snapshot state room,
                                      peserta, tim, dan ronde
  `get-my-question`                   Mengirim soal yang ditugaskan ke
                                      tim tanpa kunci jawaban
  `get-review-round`                  Mengirim hasil, kunci, dan
                                      pembahasan setelah review
  `finalize-expired-rounds`           Cron: menutup ronde yang waktu
                                      habis
  `expire-rooms`                      Cron: menutup room yang
                                      kedaluwarsa
  `finish-room`                       Mengakhiri room
  -----------------------------------------------------------------------

Operasi yang mengubah banyak tabel, terutama distribusi soal, pengiriman
jawaban, dan penambahan skor, harus dijalankan dalam transaksi agar
tidak menghasilkan data setengah jadi.

------------------------------------------------------------------------

# 21. Catatan Implementasi dan Evolusi Skema

## 21.1 Pencegahan Pengulangan Pertanyaan

Untuk memastikan satu tim tidak menerima pertanyaan yang sama lebih dari
sekali dalam satu room, sistem harus memeriksa seluruh penugasan
sebelumnya milik tim tersebut dalam room itu.

Jika jumlah soal semakin besar, pertimbangkan tabel
`team_question_history` dengan kolom:

-   `id`
-   `room_id`
-   `team_id`
-   `question_id`
-   `assigned_at`

Tambahkan UNIQUE (`room_id`, `team_id`, `question_id`). Tabel ini
membuat pemeriksaan riwayat lebih sederhana dan dapat diperbarui dalam
transaksi distribusi soal.

## 21.2 Penilaian Studi Kasus

Untuk MVP, rubrik dapat disimpan sebagai JSONB pada `questions.rubric`.
Jika kebutuhan penilaian berkembang, rubrik dapat dinormalisasi menjadi:

-   `grading_rubrics`
-   `grading_criteria`
-   `answer_grade_details`

Dengan begitu, moderator dapat memberikan nilai per kriteria dan peserta
dapat melihat rincian evaluasinya.

## 21.3 Organisasi dan Identitas Visual

Jika SOSMIN nantinya digunakan oleh banyak organisasi, tambahkan
entitas `organizations` dan hubungkan room, moderator, kategori, serta
bank soal dengan organisasi terkait. Logo organisasi dan logo biro dapat
disimpan sebagai URL aset di entitas organisasi atau pengaturan
branding. Untuk MVP satu organisasi, placeholder logo dapat dikelola di
konfigurasi frontend terlebih dahulu.

## 21.4 Perluasan Jumlah Pertanyaan

MVP menetapkan satu pertanyaan per tim per ronde. Struktur
`round_questions` tetap menggunakan tabel terpisah agar pada versi
berikutnya satu tim dapat menerima beberapa pertanyaan dalam satu ronde
tanpa merombak keseluruhan model data.

------------------------------------------------------------------------

# 22. Ringkasan Keputusan MVP

  -----------------------------------------------------------------------
  Area                                Keputusan
  ----------------------------------- -----------------------------------
  Platform                            Website responsif

  Nama                                SOSMIN

  Pengguna                            Super Admin, Moderator, Peserta

  Akses peserta                       Guest melalui kode room

  Pengelompokan                       Tim, dikelola moderator

  Pemilihan level                     Bebas setiap ronde, level 1--4

  Distribusi soal                     Berbeda untuk setiap tim

  Jumlah soal                         Satu soal per tim per ronde

  Tipe soal                           Pilihan ganda, benar/salah, esai,
                                      studi kasus

  Pengiriman                          Satu jawaban final oleh perwakilan

  Timer awal                          60 detik, dapat diatur moderator

  Mulai timer                         Ketika moderator membuka tahap
                                      pengerjaan

  Penilaian                           Otomatis untuk objektif, manual
                                      untuk esai/studi kasus

  Pembahasan                          Setelah semua tim menjawab atau
                                      waktu habis

  Peringkat                           Leaderboard tim

  Bonus kecepatan                     Tidak digunakan pada MVP

  Teknologi                           Next.js, TypeScript, Tailwind CSS,
                                      Supabase, Vercel

  Branding                            Putih dan electric red

  Logo                                Dummy organisasi dan dummy Biro
                                      Kestari sampai aset resmi tersedia

  Identitas peserta                  Supabase Anonymous Auth + RPC join
  Keamanan kunci                     Tabel privat + RPC review
  Konsistensi waktu                  `rounds.ends_at` + pause offset
  Penutupan ronde                    Otomatis (guard + pg_cron)
  Riwayat soal                       `team_question_history`
  Audit                              `room_events`
  -----------------------------------------------------------------------

------------------------------------------------------------------------

**Akhir Bagian I--II --- SOSMIN PRD & ERD v1.1**

Bagian III di bawah ini melengkapi dokumen dengan spesifikasi
implementasi yang siap dijadikan migration dan kontrak backend. Jika ada
perbedaan antara Bagian II dan Bagian III, Bagian III yang berlaku.

------------------------------------------------------------------------

# BAGIAN III --- SPESIFIKASI IMPLEMENTASI

# 23. Skema SQL Final

Bagian ini adalah DDL referensi untuk Supabase PostgreSQL. Jalankan
sebagai satu migration awal, lalu tambahkan migration terpisah untuk
perubahan berikutnya. Nama objek mengikuti §15.

## 23.1 Ekstensi, enum, dan helper

``` sql
create extension if not exists pgcrypto;
create extension if not exists pg_cron;

create type public.user_role as enum ('super_admin', 'moderator');
create type public.room_status as enum ('waiting', 'active', 'paused', 'finished');
create type public.round_status as enum ('selecting', 'answering', 'review', 'finished');
create type public.team_round_status as enum ('selecting', 'answering', 'submitted', 'timeout', 'skipped');
create type public.question_type as enum ('multiple_choice', 'true_false', 'essay', 'case_study');
create type public.grading_status as enum ('pending', 'auto_graded', 'manually_graded');

-- Helper peran. SECURITY DEFINER diperlukan agar policy tidak rekursif.
create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active and p.role = 'super_admin'
  );
$$;

create or replace function public.is_staff_for_room(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.rooms r
    join public.profiles p on p.id = auth.uid()
    where r.id = p_room_id
      and p.is_active
      and (p.role = 'super_admin'
           or (p.role = 'moderator' and r.host_id = p.id))
  );
$$;

create or replace function public.is_participant_of(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.participants p
    where p.room_id = p_room_id and p.auth_user_id = auth.uid()
  );
$$;

create or replace function public.my_participant_id(p_room_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.id from public.participants p
  where p.room_id = p_room_id and p.auth_user_id = auth.uid()
  limit 1;
$$;

create or replace function public.my_team_id(p_room_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select tm.team_id
  from public.team_members tm
  join public.participants p on p.id = tm.participant_id
  where tm.room_id = p_room_id and p.auth_user_id = auth.uid()
  limit 1;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
```

## 23.2 DDL tabel

``` sql
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   varchar(120) not null check (length(btrim(full_name)) between 1 and 120),
  role        public.user_role not null default 'moderator',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 1 and 100),
  description text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index categories_name_lower_uq on public.categories (lower(name));

create table public.questions (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid not null references public.categories(id) on delete restrict,
  question_text    text not null check (length(btrim(question_text)) between 5 and 5000),
  question_type    public.question_type not null,
  difficulty_level smallint not null check (difficulty_level between 1 and 4),
  base_points      int not null check (base_points >= 0),
  is_active        boolean not null default true,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.question_options (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.questions(id) on delete cascade,
  option_label varchar(5) not null,
  option_text  text not null check (length(btrim(option_text)) between 1 and 2000),
  sort_order   smallint not null default 0,
  unique (question_id, option_label),
  unique (question_id, sort_order)
);

create table public.question_answer_keys (
  question_id      uuid primary key references public.questions(id) on delete cascade,
  answer_data      jsonb not null,
  explanation      text,
  source_reference text,
  rubric           jsonb,
  grading_notes    text,
  updated_at       timestamptz not null default now()
);

create table public.rooms (
  id                        uuid primary key default gen_random_uuid(),
  room_code                 varchar(12) not null unique
                            check (room_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  room_name                 varchar(120) not null check (length(btrim(room_name)) between 1 and 120),
  host_id                   uuid not null references public.profiles(id) on delete restrict,
  status                    public.room_status not null default 'waiting',
  max_teams                 int not null default 8 check (max_teams between 2 and 20),
  question_duration_seconds int not null default 60
                            check (question_duration_seconds between 10 and 3600),
  current_round_number      int not null default 0 check (current_round_number >= 0),
  expires_at                timestamptz not null default now() + interval '24 hours',
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  finished_at               timestamptz
);

create table public.participants (
  id                 uuid primary key default gen_random_uuid(),
  room_id            uuid not null references public.rooms(id) on delete cascade,
  auth_user_id       uuid references auth.users(id) on delete set null,
  display_name       varchar(80) not null check (length(btrim(display_name)) between 1 and 80),
  is_connected       boolean not null default false,
  joined_at          timestamptz not null default now(),
  last_seen_at       timestamptz not null default now(),
  unique (id, room_id),
  unique (room_id, auth_user_id)
);

create unique index participants_room_display_name_uq
  on public.participants (room_id, lower(display_name));
create index participants_room_idx on public.participants (room_id);
create index participants_auth_user_idx on public.participants (auth_user_id);

create table public.participant_sessions (
  participant_id uuid primary key references public.participants(id) on delete cascade,
  token_hash     text not null,
  created_at     timestamptz not null default now(),
  last_seen_at   timestamptz not null default now()
);

create table public.teams (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.rooms(id) on delete cascade,
  team_name  varchar(80) not null check (length(btrim(team_name)) between 1 and 80),
  team_code  varchar(12),
  created_at timestamptz not null default now(),
  unique (room_id, team_name),
  unique (id, room_id)
);
create index teams_room_idx on public.teams (room_id);

create table public.team_members (
  id                uuid primary key default gen_random_uuid(),
  room_id           uuid not null,
  team_id           uuid not null,
  participant_id    uuid not null,
  is_representative boolean not null default false,
  joined_at         timestamptz not null default now(),
  unique (participant_id),
  unique (team_id, participant_id),
  constraint team_members_team_room_fk
    foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade,
  constraint team_members_participant_room_fk
    foreign key (participant_id, room_id) references public.participants(id, room_id) on delete cascade
);
create unique index team_members_one_representative_uq
  on public.team_members (team_id) where is_representative;
create index team_members_team_idx on public.team_members (team_id);
create index team_members_participant_idx on public.team_members (participant_id);

create table public.rounds (
  id                  uuid primary key default gen_random_uuid(),
  room_id             uuid not null references public.rooms(id) on delete cascade,
  round_number        int not null check (round_number > 0),
  status              public.round_status not null default 'selecting',
  selection_started_at timestamptz,
  started_at          timestamptz,
  ends_at             timestamptz,
  paused_at           timestamptz,
  total_paused_ms     bigint not null default 0 check (total_paused_ms >= 0),
  review_started_at   timestamptz,
  finished_at         timestamptz,
  created_at          timestamptz not null default now(),
  unique (room_id, round_number),
  unique (id, room_id),
  check (ends_at is null or started_at is null or ends_at > started_at)
);
create index rounds_room_number_idx on public.rounds (room_id, round_number);
create index rounds_active_deadline_idx
  on public.rounds (ends_at) where status = 'answering' and paused_at is null;

create table public.team_rounds (
  id             uuid primary key default gen_random_uuid(),
  room_id        uuid not null,
  round_id       uuid not null,
  team_id        uuid not null,
  selected_level smallint check (selected_level between 1 and 4),
  status         public.team_round_status not null default 'selecting',
  selected_at    timestamptz,
  submitted_at   timestamptz,
  created_at     timestamptz not null default now(),
  unique (round_id, team_id),
  unique (id, round_id),
  constraint team_rounds_round_room_fk
    foreign key (round_id, room_id) references public.rounds(id, room_id) on delete cascade,
  constraint team_rounds_team_room_fk
    foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade
);
create index team_rounds_round_idx on public.team_rounds (round_id);
create index team_rounds_team_idx on public.team_rounds (team_id);

create table public.round_questions (
  id            uuid primary key default gen_random_uuid(),
  round_id      uuid not null,
  team_round_id uuid not null,
  question_id   uuid not null references public.questions(id) on delete restrict,
  sequence      int not null default 1 check (sequence > 0),
  max_points    int not null check (max_points >= 0),
  assigned_at   timestamptz not null default now(),
  unique (team_round_id, sequence),
  unique (team_round_id, question_id),
  unique (round_id, question_id),
  constraint round_questions_team_round_fk
    foreign key (team_round_id, round_id) references public.team_rounds(id, round_id) on delete cascade
);
create index round_questions_round_idx on public.round_questions (round_id);
create index round_questions_question_idx on public.round_questions (question_id);

create table public.team_question_history (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  team_id     uuid not null,
  round_id    uuid not null,
  question_id uuid not null references public.questions(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  unique (room_id, team_id, question_id),
  unique (round_id, team_id),
  unique (round_id, question_id),
  constraint team_question_history_team_room_fk
    foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade,
  constraint team_question_history_round_room_fk
    foreign key (round_id, room_id) references public.rounds(id, room_id) on delete cascade
);
create index team_question_history_team_idx
  on public.team_question_history (room_id, team_id);

create table public.answers (
  id             uuid primary key default gen_random_uuid(),
  team_round_id  uuid not null unique references public.team_rounds(id) on delete cascade,
  submitted_by   uuid references public.participants(id) on delete set null,
  answer_data    jsonb not null,
  max_points     int not null check (max_points >= 0),
  is_correct     boolean,
  score_awarded  int check (score_awarded >= 0),
  grading_status public.grading_status not null default 'pending',
  feedback       text,
  graded_by      uuid references public.profiles(id) on delete set null,
  submitted_at   timestamptz not null default now(),
  graded_at      timestamptz,
  check (score_awarded is null or score_awarded <= max_points),
  check (
    (grading_status = 'pending' and score_awarded is null)
    or (grading_status <> 'pending' and score_awarded is not null)
  )
);
create index answers_team_round_idx on public.answers (team_round_id);

create table public.scores (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms(id) on delete cascade,
  team_id      uuid not null,
  round_id     uuid not null,
  base_points  int not null default 0 check (base_points >= 0),
  bonus_points int not null default 0 check (bonus_points >= 0),
  max_points   int not null default 0 check (max_points >= 0),
  total_points int generated always as (base_points + bonus_points) stored,
  graded_at    timestamptz,
  created_at   timestamptz not null default now(),
  unique (team_id, round_id),
  constraint scores_team_room_fk
    foreign key (team_id, room_id) references public.teams(id, room_id) on delete cascade,
  constraint scores_round_room_fk
    foreign key (round_id, room_id) references public.rounds(id, room_id) on delete cascade
);
create index scores_room_idx on public.scores (room_id);
create index scores_round_idx on public.scores (round_id);

create table public.room_events (
  id                   bigint generated always as identity primary key,
  room_id              uuid not null references public.rooms(id) on delete cascade,
  actor_profile_id     uuid references public.profiles(id) on delete set null,
  actor_participant_id uuid references public.participants(id) on delete set null,
  event_type           varchar(80) not null,
  payload              jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now()
);
create index room_events_room_created_idx
  on public.room_events (room_id, created_at desc);
```

## 23.3 Trigger, seed, dan publikasi Realtime

``` sql
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger categories_touch before update on public.categories
  for each row execute function public.touch_updated_at();
create trigger questions_touch before update on public.questions
  for each row execute function public.touch_updated_at();
create trigger rooms_touch before update on public.rooms
  for each row execute function public.touch_updated_at();

-- Pastikan soal yang ditugaskan sesuai level tim.
create or replace function public.validate_round_question_level()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_selected smallint;
  v_level smallint;
begin
  select tr.selected_level, q.difficulty_level
    into v_selected, v_level
  from public.team_rounds tr
  join public.questions q on q.id = new.question_id
  where tr.id = new.team_round_id;

  if v_selected is null then
    raise exception 'LEVEL_NOT_SELECTED';
  end if;
  if v_level <> v_selected then
    raise exception 'LEVEL_MISMATCH';
  end if;
  return new;
end;
$$;

create trigger round_questions_level_check
  before insert or update on public.round_questions
  for each row execute function public.validate_round_question_level();

-- Kategori awal (contoh; aman dijalankan berulang).
insert into public.categories (name, description) values
  ('Surat-menyurat', 'Tata naskah dinas dan korespondensi organisasi'),
  ('Proposal', 'Penyusunan dan evaluasi proposal kegiatan'),
  ('LPJ', 'Laporan pertanggungjawaban kegiatan'),
  ('Notulensi', 'Pencatatan dan dokumentasi rapat'),
  ('Kesekretariatan', 'Administrasi kesekretariatan dan arsip'),
  ('Keuangan', 'Administrasi keuangan organisasi'),
  ('SOP', 'Standar operasional prosedur'),
  ('Tata Kelola Organisasi', 'Struktur, tugas, dan tata kelola organisasi')
on conflict do nothing;

-- Publikasi Realtime. RLS tetap berlaku pada setiap baris.
alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.rounds;
alter publication supabase_realtime add table public.team_rounds;
alter publication supabase_realtime add table public.answers;
alter publication supabase_realtime add table public.scores;
alter publication supabase_realtime add table public.participants;
alter publication supabase_realtime add table public.teams;
alter publication supabase_realtime add table public.team_members;

alter table public.rooms replica identity full;
alter table public.rounds replica identity full;
alter table public.team_rounds replica identity full;
alter table public.answers replica identity full;
alter table public.scores replica identity full;
alter table public.participants replica identity full;
alter table public.teams replica identity full;
alter table public.team_members replica identity full;
```

Catatan operasional:

-   `profiles` **tidak** dibuat otomatis untuk semua `auth.users`, karena
    peserta adalah user anonymous. Akun staf dibuat melalui Supabase
    Admin API atau Edge Function dengan service role, lalu baris
    `profiles` di-insert eksplisit.
-   Aktifkan **Anonymous Sign-Ins** pada Supabase Auth. Peserta memanggil
    `signInAnonymously()` sebelum `join-room`. Sesi anonymous dipersistenkan
    Supabase JS sehingga refresh halaman tidak kehilangan identitas.
-   Hash token sesi disimpan di `participant_sessions`, bukan di
    `participants`, sehingga tabel peserta aman untuk Realtime. Token
    mentah hanya disimpan di perangkat peserta; fungsinya untuk binding
    perangkat, audit, dan pemulihan yang dimoderasi.
-   Kode room dibuat oleh RPC `create-room` menggunakan alfabet
    `A-HJ-NP-Z2-9` (tanpa I, O, 0, 1) dan retry maksimal 5 kali bila
    terjadi benturan UNIQUE.
-   Jangan menghapus soal yang sudah pernah dipakai; ubah `is_active`
    menjadi `false` agar riwayat tetap utuh.
-   Hapus data room lama hanya melalui proses retensi yang juga
    mempertimbangkan `team_question_history` dan `room_events`.

## 23.4 Fungsi baca dan RPC inti

Semua fungsi berikut `SECURITY DEFINER`, `SET search_path = ''`, dan
memvalidasi `auth.uid()`. Berikan `EXECUTE` hanya kepada role
`authenticated`, bukan `anon`/`public`.

Catatan penamaan: operasi pada §20 dan tabel kontrak memakai tanda
hubung agar mudah dibaca (mis. `get-my-question`), sedangkan nama fungsi
SQL sebenarnya memakai underscore (`get_my_question`). Keduanya merujuk
operasi yang sama.

Generator kode room:

``` sql
create or replace function public.generate_room_code()
returns text
language plpgsql
security definer set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..6 loop
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return result;
end;
$$;
```

`create-room` memanggil generator ini di dalam loop 5 kali dan menangani
`unique_violation` pada `rooms.room_code`. Jika tetap gagal, lempar
`CODE_GENERATION_FAILED`.

### `get_room_state(p_room_code text)`

Mengembalikan satu JSON dengan bentuk:

``` json
{
  "server_time": "2026-12-05T10:00:00Z",
  "room": { "id": "...", "code": "AB12CD", "name": "...", "status": "active",
            "current_round_number": 2, "duration_seconds": 60 },
  "me": { "participant_id": "...", "display_name": "...",
          "team_id": "...", "team_name": "...", "is_representative": true },
  "round": { "id": "...", "number": 2, "status": "answering",
             "ends_at": "...", "paused_at": null,
             "selected_level": 2, "team_round_status": "answering",
             "has_question": true, "has_submitted": false },
  "teams": [ { "id": "...", "name": "...", "members": 4 } ],
  "progress": { "teams_total": 4, "teams_terminal": 2 },
  "leaderboard": [ { "team_id": "...", "team_name": "...", "total_points": 300,
                     "max_points": 500, "is_final": false } ]
}
```

Aturan:

-   Peserta hanya menerima data room yang diikutinya; staf hanya room
    yang menjadi tanggung jawabnya.
-   Untuk staf, `me` bernilai `null` dan `teams` boleh memuat status
    tiap tim; untuk peserta, status tim lain hanya tersedia sebagai
    agregat `progress`.
-   `leaderboard` dihitung dari `scores`, bukan dari state klien.
-   `progress` hanya berisi agregat jumlah tim dan tim yang sudah
    terminal (`submitted`/`timeout`/`skipped`), sehingga peserta tidak
    perlu membaca status tim lain secara langsung.
-   `server_time` dipakai klien untuk menghitung offset jam.
-   Saat `round.status = 'review'` atau `finished`, field review boleh
    ditambahkan; sebelum itu tidak.

### `get-my-question(p_team_round_id uuid)`

Mengembalikan soal yang ditugaskan **tanpa** `answer_data`,
`explanation`, `source_reference`, `rubric`, dan `grading_notes`.

``` json
{
  "team_round_id": "...",
  "round_id": "...",
  "question": {
    "id": "...", "text": "...", "type": "multiple_choice",
    "difficulty_level": 2, "base_points": 200,
    "options": [ { "label": "A", "text": "..." },
                 { "label": "B", "text": "..." } ]
  },
  "server_time": "...",
  "ends_at": "..."
}
```

Validasi: pemanggil adalah anggota tim tersebut (atau staf room), ronde
berstatus `answering`/`review`, dan `round_questions` ada. Untuk
`true_false`, `options` berisi dua opsi tetap (`true`/`false`). Untuk
`essay`/`case_study`, `options` kosong.

### `get-review-round(p_round_id uuid)`

Hanya boleh dipanggil staf room atau peserta room ketika
`rounds.status in ('review','finished')`. Mengembalikan:

-   daftar tim, soal, level, jawaban, status, skor, dan feedback;
-   `explanation`, `source_reference`, `rubric`, serta kunci jawaban;
-   total skor ronde dan leaderboard terkini.

Sebelum `review`, fungsi ini melempar `REVIEW_NOT_OPEN`.

## 23.5 Kontrak RPC tulis

Semua RPC tulis mengembalikan JSON `{ "ok": true, ... }` atau melempar
exception dengan kode yang stabil. Kode error yang dipakai UI:

| Kode | Arti |
|------|------|
| `AUTH_REQUIRED` | Tidak ada sesi |
| `FORBIDDEN` | Bukan staf/peserta yang berhak |
| `ROOM_NOT_FOUND` | Kode room tidak valid |
| `ROOM_NOT_WAITING` | Join ditolak karena permainan sudah mulai |
| `ROOM_FULL` | Jumlah tim sudah mencapai `max_teams` |
| `NAME_TAKEN` | Nama tampilan sudah dipakai di room tersebut |
| `CODE_GENERATION_FAILED` | Gagal membuat kode room unik setelah retry |
| `ROOM_NOT_ACTIVE` | Aksi membutuhkan room aktif |
| `ROOM_PAUSED` | Aksi ditolak saat jeda |
| `ROUND_NOT_SELECTING` | Pemilihan level sudah ditutup |
| `ROUND_NOT_ANSWERING` | Ronde tidak menerima jawaban |
| `ROUND_TIME_UP` | Waktu pengerjaan habis |
| `NOT_TEAM_MEMBER` | Bukan anggota tim |
| `NOT_REPRESENTATIVE` | Bukan perwakilan |
| `ALREADY_SUBMITTED` | Jawaban sudah ada |
| `INSUFFICIENT_QUESTIONS` | Bank soal tidak cukup untuk level tertentu |
| `INVALID_LEVEL` | Level di luar 1–4 |
| `LEVEL_NOT_SELECTED` | Tim belum memilih level saat distribusi |
| `LEVEL_MISMATCH` | Soal tidak sesuai level tim |
| `INVALID_ANSWER` | Bentuk jawaban tidak sesuai tipe soal |
| `SCORE_OUT_OF_RANGE` | Nilai manual melebihi `max_points` |
| `INVALID_TRANSITION` | Transisi status tidak diizinkan |
| `PENDING_GRADING` | Ronde belum dapat ditutup karena ada nilai pending |
| `REVIEW_NOT_OPEN` | Data review diminta sebelum tahap review |

| RPC | Pemanggil | Validasi inti | Efek |
|-----|-----------|---------------|------|
| `create-room(name, max_teams, duration)` | staf | peran staf, batas nilai | insert room + kode unik + event |
| `update-room(room_id, name, max_teams, duration)` | staf host | room `waiting`, batas nilai | update pengaturan room |
| `create-team(room_id, name)` | staf host | room `waiting`, jumlah tim < `max_teams`, nama unik | insert team |
| `remove-team-member(team_id, participant_id)` | staf host | room `waiting`, peserta anggota tim | hapus keanggotaan |
| `delete-team(team_id)` | staf host | room `waiting`, tim kosong | hapus tim |
| `join-room(code, display_name, session_token)` | peserta | room `waiting`, nama unik, rate limit | insert participant (idempoten per `auth_user_id`) |
| `touch-session(participant_id, session_token)` | peserta | hash token cocok | update `last_seen_at`/`is_connected` |
| `assign-team(room_id, participant_id, team_id)` | staf | room `waiting`, peserta & tim satu room | insert `team_members` |
| `set-representative(team_id, participant_id)` | staf | peserta anggota tim, belum submit di ronde aktif | pindahkan flag perwakilan + event |
| `start-round(room_id)` | staf | room aktif/waiting, tidak ada ronde berjalan, ada tim | insert `rounds` + `team_rounds` |
| `select-difficulty(team_round_id, level)` | anggota tim | ronde `selecting`, room aktif, belum dijeda | set level + status |
| `start-answering(round_id)` | staf | semua tim siap atau force, distribusi berhasil | panggil distribusi, set timer server |
| `open-review(round_id)` | staf | ronde `answering`, konfirmasi paksa | tim belum terminal → `timeout`, buka review |
| `submit-answer(team_round_id, answer_data)` | perwakilan | status, waktu, kepemilikan, belum ada jawaban | insert answer, auto-grade, recalculate |
| `grade-answer(answer_id, score, feedback)` | staf | ronde `review`, skor ≤ `max_points` | update answer, recalculate, event |
| `finish-round(round_id)` | staf | ronde `review`, semua graded | set `finished` |
| `pause-room(room_id)` / `resume-room(room_id)` | staf | room `active`/`paused` | set `paused_at`, geser `ends_at` |
| `finish-room(room_id)` | staf | room belum `finished` | set `finished`, event |
| `get-leaderboard(room_id)` | staf/peserta room | keanggotaan | agregasi skor |

Aturan tambahan:

-   `start-answering` menerima parameter `force boolean`. Jika `false`
    dan masih ada tim tanpa level, RPC melempar `INVALID_TRANSITION`.
    Jika `true`, tim tanpa level diubah menjadi `skipped`. Minimal satu
    tim harus sudah memilih level; jika tidak, tolak dengan
    `INVALID_TRANSITION`.
-   `join-room` idempoten: bila `participants` untuk `auth_user_id` dan
    room tersebut sudah ada, RPC mengembalikan baris yang sama tanpa
    mengubah nama tampilan, bahkan jika room sudah `active`. Join baru
    hanya diizinkan saat room `waiting`. Hash token ditulis ke
    `participant_sessions`, bukan ke `participants`.
-   `join-room` menolak nama yang hanya berisi spasi atau karakter
    kontrol, dan menormalkan spasi ganda.
-   `submit-answer` memvalidasi bentuk `answer_data` (§25) sebelum
    menulis; jawaban objektif dinilai dalam transaksi yang sama.
-   `open-review` dipakai moderator untuk mempercepat pembahasan. Tim
    yang belum terminal diubah menjadi `timeout`, timer dihentikan, dan
    ronde masuk `review` dalam transaksi yang sama.
-   `finish-round` gagal dengan `PENDING_GRADING` bila masih ada jawaban
    `pending`.
-   `pause-room` hanya valid saat ronde berstatus `selecting` atau
    `answering` **dan** `now() < ends_at` (untuk answering). Jika tidak
    ada ronde yang dapat dijeda, lempar `INVALID_TRANSITION` dan jangan
    mengubah status room.
-   `resume-room` hanya valid jika room `paused` dan memiliki
    `rounds.paused_at`; jika tidak, lempar `INVALID_TRANSITION`.
-   `finish-room` menutup ronde yang masih berjalan (set `finished`,
    `paused_at = NULL`), lalu set room `finished`. Aksi ini final.
-   `start-round` memperbarui `rooms.current_round_number` dan membuat
    `team_rounds` untuk semua tim yang ada saat itu. Tim yang dibuat
    setelah ronde dimulai tidak ikut ronde berjalan.
-   `get-review-round` tidak mengembalikan `grading_notes` kepada
    peserta; field itu hanya untuk staf.

## 23.6 Timer, pause, dan cron

`pause-room`:

``` sql
-- staf; lock room lebih dulu, lalu ronde (urutan lock: rooms -> rounds)
select id from public.rooms where id = p_room_id and status = 'active' for update;

update public.rounds
   set paused_at = now()
 where id = (select id from public.rounds
             where room_id = p_room_id and status in ('selecting','answering')
             order by round_number desc limit 1)
   and paused_at is null
   and (status = 'selecting' or (ends_at is not null and ends_at > now()));

update public.rooms set status = 'paused' where id = p_room_id and status = 'active';
```

RPC harus memeriksa jumlah baris ronde yang ter-update. Jika 0, lempar
`INVALID_TRANSITION` dan jangan mengubah `rooms.status`.

`resume-room`:

``` sql
-- staf; lock room lebih dulu
select id from public.rooms where id = p_room_id and status = 'paused' for update;
update public.rounds
   set total_paused_ms = total_paused_ms
         + (extract(epoch from (now() - paused_at)) * 1000)::bigint,
       ends_at = case when ends_at is null then null
                      else ends_at + (now() - paused_at) end,
       paused_at = null
 where room_id = p_room_id and paused_at is not null;

update public.rooms set status = 'active' where id = p_room_id and status = 'paused';
```

Sama seperti pause: jika tidak ada ronde dengan `paused_at` yang
ter-update, jangan ubah status room.

Job penutup ronde (dijadwalkan setiap 5 detik):

``` sql
create or replace function public.finalize_expired_rounds()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_count int := 0;
begin
  for r in
    select ro.id
    from public.rounds ro
    join public.rooms rm on rm.id = ro.room_id
    where ro.status = 'answering'
      and ro.paused_at is null
      and ro.ends_at is not null
      and ro.ends_at <= now()
      and rm.status = 'active'
    for update of ro skip locked
  loop
    update public.team_rounds tr
       set status = 'timeout'
     where tr.round_id = r.id
       and tr.status in ('selecting', 'answering');

    update public.rounds
       set status = 'review', review_started_at = now()
     where id = r.id;

    perform public.recalculate_round_scores(r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

select cron.schedule(
  'finalize-expired-rounds',
  '5 seconds',
  $$ select public.finalize_expired_rounds(); $$
);
```

Job kedaluwarsa room:

``` sql
create or replace function public.expire_rooms()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare v_count int;
begin
  update public.rooms
     set status = 'finished', finished_at = now()
   where status = 'waiting' and expires_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

select cron.schedule('expire-rooms', '*/10 * * * *', $$ select public.expire_rooms(); $$);
```

Catatan:

-   Jika `pg_cron` tidak tersedia pada paket yang dipakai, jadwalkan
    `finalize_expired_rounds` dan `expire_rooms` melalui Supabase
    Scheduled Edge Function dengan interval yang sama. Guard RPC tetap
    menjadi lapisan utama.
-   Job hanya memproses room `active`; room `paused` tidak pernah
    ditutup otomatis.
-   `ends_at` sudah digeser saat resume, sehingga tidak ada time lost
    atau time gained.

------------------------------------------------------------------------

# 24. RLS --- Contoh Policy SQL

Semua tabel memakai RLS. Hanya policy SELECT yang dibuat untuk client;
mutasi dilakukan RPC `SECURITY DEFINER`.

``` sql
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_answer_keys enable row level security;
alter table public.rooms enable row level security;
alter table public.participants enable row level security;
alter table public.participant_sessions enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.rounds enable row level security;
alter table public.team_rounds enable row level security;
alter table public.round_questions enable row level security;
alter table public.team_question_history enable row level security;
alter table public.answers enable row level security;
alter table public.scores enable row level security;
alter table public.room_events enable row level security;

-- Profil: diri sendiri atau Super Admin.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_super_admin());

-- Bank soal: hanya staf.
create policy categories_select on public.categories
  for select to authenticated using (public.is_staff());

create policy questions_select on public.questions
  for select to authenticated using (public.is_staff());

create policy question_options_select on public.question_options
  for select to authenticated
  using (public.is_staff() and exists (
    select 1 from public.questions q
    where q.id = question_options.question_id and q.is_active
  ));

-- Tidak ada policy untuk question_answer_keys.
-- Bahkan staf membaca lewat RPC get-review-round.

create policy rooms_select on public.rooms
  for select to authenticated
  using (public.is_staff_for_room(id) or public.is_participant_of(id));

create policy participants_select on public.participants
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

create policy teams_select on public.teams
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

create policy team_members_select on public.team_members
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

create policy rounds_select on public.rounds
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

create policy team_rounds_select on public.team_rounds
  for select to authenticated
  using (public.is_staff_for_room(room_id) or team_id = public.my_team_id(room_id));

-- Soal yang ditugaskan hanya dikirim lewat RPC, bukan SELECT langsung.
create policy round_questions_select_staff on public.round_questions
  for select to authenticated using (public.is_staff());

create policy team_question_history_select_staff on public.team_question_history
  for select to authenticated using (public.is_staff());

-- Jawaban: tim sendiri, staf, atau semua peserta room saat review.
create or replace function public.can_view_answer(p_team_round_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.team_rounds tr
    join public.rounds r on r.id = tr.round_id
    where tr.id = p_team_round_id
      and (
        public.is_staff_for_room(tr.room_id)
        or exists (
          select 1
          from public.team_members tm
          join public.participants p on p.id = tm.participant_id
          where tm.team_id = tr.team_id and p.auth_user_id = auth.uid()
        )
        or (r.status in ('review', 'finished') and public.is_participant_of(tr.room_id))
      )
  );
$$;

create policy answers_select on public.answers
  for select to authenticated using (public.can_view_answer(team_round_id));

create policy scores_select on public.scores
  for select to authenticated
  using (public.is_staff_for_room(room_id) or public.is_participant_of(room_id));

create policy room_events_select_staff on public.room_events
  for select to authenticated using (public.is_staff_for_room(room_id));

-- participant_sessions tidak memiliki policy SELECT sama sekali.
-- Hash token hanya diakses RPC join-room/touch-session dan service role.
```

Catatan:

-   `participants` boleh dipublikasikan ke Realtime karena tidak lagi
    memuat hash token. `participant_sessions` tidak dipublikasikan.
    `auth_user_id` hanyalah UUID internal, bukan kredensial.
-   RPC `SECURITY DEFINER` berjalan sebagai owner tabel dan melewati
    RLS. Karena itu setiap RPC wajib memvalidasi peran dan kepemilikan
    secara eksplisit; jangan mengandalkan RLS di dalam RPC.
-   Untuk operasi admin (CRUD soal, kategori, moderator), gunakan Server
    Action/Route Handler Next.js dengan service role di server. Kunci
    service role tidak boleh pernah dikirim ke browser.
-   Tambahkan `revoke execute ... from public, anon` dan
    `grant execute ... to authenticated` untuk setiap RPC permainan.

------------------------------------------------------------------------

# 25. Format Data dan Validasi

## 25.1 Bentuk `answer_data`

| Tipe soal | Bentuk jawaban | Bentuk kunci | Validasi |
|-----------|----------------|--------------|----------|
| `multiple_choice` | `{"option_label":"B"}` | `{"option_label":"B"}` | label harus ada di `question_options` |
| `true_false` | `{"value":true}` | `{"value":true}` | harus boolean |
| `essay` | `{"text":"..."}` | `{"expected_keywords":["..."],"sample_answer":"..."}` | teks 1–5000 karakter |
| `case_study` | `{"text":"..."}` | `{"sample_answer":"...","criteria":[...]}` | teks 1–10000 karakter |

Aturan:

-   Untuk objektif, perbandingan dilakukan pada JSONB yang sudah
    dinormalisasi (hanya key yang diizinkan), bukan pada string mentah.
-   `essay` dan `case_study` tidak pernah dinilai otomatis pada MVP.
-   Teks jawaban disimpan apa adanya, tetapi dirender sebagai teks
    (bukan HTML) di UI untuk mencegah XSS.
-   Tolak jawaban kosong atau hanya spasi. Timeout bukan jawaban kosong;
    timeout tidak membuat baris `answers`.
-   `answer_data` maksimal 16 KB; validasi ini juga dilakukan di RPC
    sebelum insert.

## 25.2 Bentuk `rubric`

Rubrik MVP disimpan sebagai JSONB pada `question_answer_keys.rubric`:

``` json
{
  "criteria": [
    { "key": "identifikasi_masalah", "label": "Identifikasi masalah", "max": 40 },
    { "key": "solusi", "label": "Solusi yang diajukan", "max": 40 },
    { "key": "justifikasi", "label": "Justifikasi", "max": 20 }
  ]
}
```

Total `max` setiap kriteria harus sama dengan `questions.base_points`.
Moderator memberi satu nilai total pada MVP; rincian per kriteria dapat
ditambahkan di v2 (§21.2).

------------------------------------------------------------------------

# 26. Algoritma Kritis

## 26.1 Locking, urutan, dan idempotensi

Aturan yang wajib diikuti semua RPC tulis:

1.  Urutan lock selalu **rooms → rounds → team_rounds → answers**.
    Jangan mengunci dengan urutan berbeda untuk menghindari deadlock.
2.  Gunakan `SELECT ... FOR UPDATE` pada baris yang akan diubah, atau
    `FOR UPDATE OF` pada join yang menyentuh beberapa tabel.
3.  Distribusi soal memakai `pg_advisory_xact_lock(hashtext('room:' || room_id))`
    agar hanya satu distribusi per room berjalan.
4.  Semua RPC harus idempoten terhadap retry jaringan:
    -   `join-room` mengembalikan peserta yang sudah ada untuk
        `auth_user_id` yang sama.
    -   `submit-answer` gagal `ALREADY_SUBMITTED`, tidak menimpa.
    -   `pause-room`/`resume-room` memeriksa status sebelum menulis.
    -   `start-answering` menolak jika ronde bukan `selecting`.
5.  Perubahan status dan insert data turunannya dilakukan dalam satu
    transaksi. Jika satu insert gagal, seluruh ronde tetap `selecting`.
6.  Saat `submit-answer` memvalidasi perwakilan, kunci baris
    `team_members` (`FOR SHARE`) atau simpan `participant_id` hasil
    validasi dalam variabel, lalu gunakan nilai itu untuk `submitted_by`.
    Ini mencegah perwakilan berubah di tengah transaksi.
7.  `answers` tidak menyimpan `room_id`; RPC wajib memastikan
    `submitted_by` adalah anggota tim dari `team_round_id` yang sama
    sebelum insert. Jika ingin integritas deklaratif penuh, tambahkan
    `room_id` pada `answers` dan composite FK pada versi berikutnya.

Skenario balapan dan hasil yang diharapkan:

| Skenario | Mekanisme | Hasil |
|----------|-----------|-------|
| Dua perwakilan submit bersamaan | lock `team_rounds` + UNIQUE `answers.team_round_id` | satu sukses, satu `ALREADY_SUBMITTED` |
| Submit tepat saat waktu habis | lock ronde + cek `now() < ends_at` | setelah `ends_at` selalu `ROUND_TIME_UP` |
| Cron finalize vs submit | keduanya lock ronde | salah satu menang; tidak ada jawaban setelah review |
| Pause vs submit | submit menolak `ROUND_PAUSED` | tidak ada jawaban saat jeda |
| Dua moderator start round | lock room + cek ronde berjalan | satu sukses, satu `INVALID_TRANSITION` |
| Grade vs finish round | lock ronde + cek pending | finish ditolak bila masih pending |
| Resume vs cron | cron mengecualikan `paused_at` | ronde tidak ditutup saat jeda |

## 26.2 Distribusi soal (matching)

Karena setiap tim memilih level sebelum pengerjaan, masalah distribusi
terurai per level: tim level L hanya boleh menerima soal level L. Untuk
setiap level, gunakan maximum bipartite matching (algoritma Kuhn)
sehingga kegagalan terdeteksi secara pasti, bukan hanya heuristik.

Pseudocode:

``` text
function distribute(round_id):
    lock room (advisory)
    round = load round FOR UPDATE
    require round.status = 'selecting'
    teams = team_rounds of round where status = 'selecting'
    for team in teams:
        if team.selected_level is null:
            if force: mark skipped; remove from teams
            else: raise INVALID_TRANSITION

    result = {}                      # team_round_id -> question_id
    for level in 1..4:
        group = teams.filter(selected_level == level)
        if group is empty: continue
        pool = active questions of level, shuffled once
        allowed[t] = pool minus history(team=t, room=room)
        # Kuhn
        match_q = {}                 # question_id -> team
        for t in group sorted by |allowed[t]| ascending:
            if not augment(t, visited=new Set()):
                raise INSUFFICIENT_QUESTIONS(level)
        add matched pairs to result

    for (team_round_id, question_id) in result:
        insert round_questions(round_id, team_round_id, question_id, sequence=1,
                               max_points=question.base_points)
        insert team_question_history(room_id, team_id, round_id, question_id)
    return result

function augment(t, visited):
    for q in allowed[t] (random order):
        if q in visited: continue
        visited.add(q)
        if q not in match_q or augment(match_q[q], visited):
            match_q[q] = t
            return true
    return false
```

Implementasi:

-   Jalankan matching di dalam fungsi PostgreSQL agar satu transaksi
    dengan insert. Untuk maksimal 20 tim, biaya komputasi sangat kecil.
-   Acak urutan pool sekali per ronde agar adil, tetapi hasil matching
    tetap deterministik di dalam transaksi.
-   Sebelum `start-answering`, sediakan RPC
    `check-question-availability(room_id)` yang menjalankan algoritma
    yang sama di dalam `SAVEPOINT` lalu `ROLLBACK TO SAVEPOINT`, sehingga
    moderator melihat level mana yang kurang tanpa mengubah data.
-   Jangan pernah melakukan `ORDER BY random() LIMIT n` tanpa matching;
    cara itu dapat memberi soal duplikat atau gagal padahal stok cukup.

## 26.3 Penilaian otomatis

Saat `submit-answer`:

``` text
if question_type in (multiple_choice, true_false):
    correct = normalized(answer_data) == normalized(answer_key.answer_data)
    score = correct ? question.base_points : 0
    grading_status = 'auto_graded'
else:
    correct = null
    score = null
    grading_status = 'pending'
```

-   `max_points` selalu `round_questions.max_points` (snapshot poin soal
    saat distribusi), bukan nilai `questions.base_points` yang mungkin
    sudah berubah.
-   Nilai tidak pernah dihitung di browser.
-   Untuk jawaban objektif, `graded_at` diisi saat insert.
-   Untuk esai/studi kasus, `graded_at` diisi saat `grade-answer`.

## 26.4 Finalisasi skor dan leaderboard

``` sql
create or replace function public.recalculate_round_scores(p_round_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.scores
    (room_id, team_id, round_id, base_points, bonus_points, max_points, graded_at)
  select
    tr.room_id,
    tr.team_id,
    tr.round_id,
    coalesce((
      select sum(a.score_awarded)
      from public.answers a
      where a.team_round_id = tr.id
        and a.grading_status <> 'pending'
    ), 0),
    0,
    coalesce((
      select rq.max_points
      from public.round_questions rq
      where rq.team_round_id = tr.id and rq.sequence = 1
    ), 0),
    case
      when tr.status in ('submitted', 'timeout', 'skipped')
       and not exists (
         select 1 from public.answers a
         where a.team_round_id = tr.id and a.grading_status = 'pending'
       )
      then now()
      else null
    end
  from public.team_rounds tr
  where tr.round_id = p_round_id
  on conflict (team_id, round_id) do update
    set base_points = excluded.base_points,
        bonus_points = excluded.bonus_points,
        max_points = excluded.max_points,
        graded_at = excluded.graded_at;
end;
$$;
```

Dengan bentuk ini, tim yang masih `selecting`/`answering` tetap muncul di
leaderboard sebagai provisional (`graded_at` NULL), bukan final 0. Tim
`timeout`/`skipped` langsung final dengan 0 poin. Panggil fungsi ini juga
setelah `start-answering` agar `max_points` sudah terlihat sejak awal.

Leaderboard:

``` sql
select
  t.id as team_id,
  t.team_name,
  coalesce(sum(s.total_points), 0)::int as total_points,
  coalesce(sum(s.max_points), 0)::int as max_points,
  coalesce(bool_and(s.graded_at is not null), true) as is_final
from public.teams t
left join public.scores s
  on s.team_id = t.id and s.room_id = t.room_id
where t.room_id = p_room_id
group by t.id, t.team_name
order by total_points desc, t.team_name asc;
```

Aturan:

-   Panggil `recalculate_round_scores` setiap kali jawaban disubmit,
    dinilai, atau ronde ditutup.
-   `graded_at` hanya terisi jika seluruh jawaban tim pada ronde itu
    sudah dinilai; tim tanpa jawaban (timeout/skipped) langsung final
    dengan 0 poin.
-   Skor akhir room adalah penjumlahan `scores.total_points` seluruh
    ronde.
-   Jika nilai diubah saat review, `recalculate_round_scores` dipanggil
    ulang dan `room_events` mencatat nilai lama/baru.

------------------------------------------------------------------------

# 27. Realtime dan Sinkronisasi Klien

## 27.1 Channel

| Channel | Subscriber | Filter | Data |
|---------|------------|--------|------|
| `room:{room_id}` | semua anggota room | `room_id=eq.{id}` | `rooms`, `rounds`, `scores`, `participants`, `teams`, `team_members` |
| `team:{team_id}` | anggota tim + staf | `team_id=eq.{id}` | `team_rounds`, `answers` |
| `answers:{round_id}` | staf + peserta saat review | `round_id=eq.{id}` | `answers` (RLS membatasi) |

-   Nama channel tidak menjadi kontrol keamanan; RLS tetap menentukan
    baris yang dikirim.
-   Jangan mengirim kunci jawaban melalui broadcast manual. Data review
    diambil lewat RPC setelah status `review`.
-   Untuk peserta, `answers` tim lain baru muncul setelah review karena
    policy `can_view_answer` berubah mengikuti status ronde.
-   Realtime tidak mengirim ulang baris lama saat policy berubah. Saat
    event `rounds.status = review` diterima, klien wajib memanggil
    `get_review_round` untuk mengambil seluruh hasil.

## 27.2 Siklus state klien

1.  Connect/auth.
2.  Ambil snapshot `get-room-state` dan `get-my-question` (jika ada).
3.  Hitung `clock_offset = server_time - Date.now()`.
4.  Berlangganan channel.
5.  Setiap event: terapkan perubahan ringan, lalu jika event menyentuh
    status ronde atau skor, ambil ulang snapshot (debounce 300 ms).
6.  Saat `visibilitychange` menjadi visible atau reconnect: ambil
    snapshot ulang sebelum menerapkan event baru.

Aturan UI:

-   Timer dihitung dari `ends_at + clock_offset`; saat `paused_at` tidak
    null, timer dibekukan pada sisa waktu terakhir.
-   Tombol submit hanya aktif jika `is_representative`,
    `round.status = 'answering'`, `has_submitted = false`, dan
    `now < ends_at`.
-   Setelah submit, tombol menjadi status terkunci; tidak ada optimistic
    update yang mengubah skor.
-   Tampilkan banner "menunggu tim lain" dan "menunggu penilaian
    moderator" berdasarkan status, bukan berdasarkan timer klien.
-   Jika koneksi terputus, tampilkan status reconnect dan jangan
    mengizinkan aksi tulis sampai sesi tersambung kembali.

------------------------------------------------------------------------

# 28. Rencana Pengujian

## 28.1 Pemetaan kebutuhan fungsional

| FR | Skenario uji utama |
|----|--------------------|
| FR-01 | Login staf valid/tidak valid; role Super Admin vs Moderator |
| FR-02 | Buat room; kode unik 6 karakter; retry saat benturan |
| FR-03 | Join kode valid; kode salah; nama duplikat; room sudah mulai |
| FR-04 | Buat tim; assign peserta; tolak peserta room lain |
| FR-05 | Set perwakilan; tolak dua perwakilan; ganti sebelum submit |
| FR-06 | Pilih level 1–4; ubah sebelum answering; tolak setelahnya |
| FR-07 | Dua tim level sama mendapat soal berbeda; tidak ada soal berulang per tim |
| FR-08 | Render dan validasi empat tipe soal |
| FR-09 | Ubah durasi 10–3600 detik; nilai di luar batas ditolak |
| FR-10 | Timer memakai `ends_at`; offset jam klien tidak memengaruhi |
| FR-11 | Hanya perwakilan dapat submit; satu jawaban per tim |
| FR-12 | Submit ganda, submit setelah `ends_at`, submit saat pause ditolak |
| FR-13 | Auto-grade benar/salah untuk MC dan true/false |
| FR-14 | Grade esai/kasus; skor > max ditolak; ubah nilai saat review |
| FR-15 | Review hanya terbuka setelah semua terminal/timeout; kunci terlihat |
| FR-16 | Leaderboard sesuai skor; provisional vs final |
| FR-17 | Start/pause/resume/finish round; transisi ilegal ditolak |
| FR-18 | Event Realtime memperbarui dua klien dalam < 2 detik |
| FR-19 | Refresh peserta memulihkan sesi dan state |
| FR-20 | Riwayat ronde dan skor dapat dibaca kembali |
| FR-21 | Bank soal kurang: `start-answering` gagal dan tidak ada data setengah jadi |
| FR-22 | CRUD kategori/soal oleh Super Admin; moderator ditolak |

## 28.2 Uji konkurensi

-   Dua request `submit-answer` untuk tim yang sama secara paralel.
-   `submit-answer` dan `finalize_expired_rounds` pada milidetik yang
    sama.
-   `pause-room` saat submit sedang berjalan.
-   Dua `start-answering` paralel.
-   `grade-answer` dan `finish-round` paralel.
-   Dua `join-room` dengan `auth_user_id` yang sama.

Gunakan `pgTAP` untuk fungsi database dan uji integrasi Next.js dengan
Vitest. Untuk beban, jalankan k6/Artillery pada 20 tim × 5 peserta.

## 28.3 Uji keamanan

-   Peserta tidak dapat `select` dari `questions`,
    `question_answer_keys`, dan `round_questions`.
-   Peserta tidak dapat membaca `answers` tim lain sebelum review.
-   Peserta tidak dapat memanggil RPC staf.
-   Peserta tidak dapat submit untuk tim lain atau mengganti perwakilan.
-   `participant_sessions` tidak dapat dibaca peserta; hash token tidak
    muncul pada response PostgREST/Realtime.
-   Service role key tidak ada di bundle browser.
-   XSS: jawaban berisi `<script>` dirender sebagai teks.

## 28.4 Definition of Done MVP

-   Seluruh FR berstatus Must lulus uji.
-   Tidak ada jalur tulis langsung dari client ke tabel permainan.
-   Tidak ada kunci jawaban pada payload sebelum review (diverifikasi
    dengan inspeksi network).
-   Refresh di setiap tahap tidak mengubah state server.
-   Dua browser (moderator + peserta) menyelesaikan satu permainan penuh
    tanpa intervensi database.
-   Migration dapat dijalankan dari database kosong dan seed berhasil.

------------------------------------------------------------------------

# 29. Milestone Implementasi dan Risiko Sisa

## 29.1 Urutan pengerjaan

| Milestone | Cakupan | Keluaran |
|-----------|---------|----------|
| M0 | Setup Next.js, Supabase, Tailwind, struktur folder, environment | aplikasi kosong ter-deploy |
| M1 | Migration §23, RLS §24, seed, akun staf | database aman + login |
| M2 | Room, join, tim, perwakilan | lobby moderator/peserta |
| M3 | Ronde, pilih level, distribusi matching, timer, pause | ronde berjalan |
| M4 | Submit, auto-grade, grade manual, skor, leaderboard | permainan lengkap |
| M5 | Realtime, recovery, responsive UI, branding | pengalaman real-time |
| M6 | Uji konkurensi/keamanan, observability, deployment | MVP siap pakai |

Estimasi kasar untuk 2 pengembang: 6–8 minggu. M1–M4 adalah jalur
kritis; M5 dapat berjalan paralel setelah M3.

## 29.2 Risiko sisa dan mitigasi

| Risiko | Mitigasi |
|--------|----------|
| Penyalahgunaan anonymous auth (spam join) | Rate limit per IP/room, kapasitas room, cleanup user anonymous lama |
| `pg_cron` tidak aktif di paket Supabase | Fallback Scheduled Edge Function; guard RPC tetap |
| Realtime terlambat/terlewat | Snapshot ulang saat reconnect; event hanya pemicu, bukan sumber kebenaran |
| Bank soal tidak cocok untuk matching | RPC dry-run ketersediaan; tampilkan peringatan sebelum ronde |
| Moderator terputus | State di database; Super Admin dapat mengambil alih/menyelesaikan room |
| Peserta kehilangan localStorage | Refresh tetap aman; kehilangan total sesi hanya bisa dipulihkan dengan join ulang sebelum permainan dimulai |
| Timer perangkat tidak akurat | Offset jam server; `ends_at` otoritatif |
| Skor berubah setelah review | `room_events` + recalculate dalam transaksi; kunci setelah `finished` |

## 29.3 Yang sengaja belum masuk MVP

-   Turnamen lintas room, akun permanen peserta, analytics individu.
-   Pembuatan soal berbantuan AI, mode tanpa moderator.
-   Badge/achievement, integrasi LMS, bank soal publik.
-   Multi-organisasi dan branding per organisasi.

Semua item di atas sudah memiliki titik ekstensi pada §21 dan tidak
memerlukan perombakan skema inti.

------------------------------------------------------------------------

**Akhir dokumen --- SOSMIN PRD & ERD v1.1**
