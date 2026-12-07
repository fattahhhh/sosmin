# SOSMIN

## Product Requirements Document (PRD) & Entity Relationship Diagram (ERD)

**Dokumen:** PRD dan ERD\
**Produk:** SOSMIN\
**Deskripsi:** Interactive Administrative Learning Platform\
**Versi:** 1.0\
**Status:** Draft untuk validasi dan pengembangan MVP\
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

## 5.2 Distribusi Pertanyaan

-   Setiap tim menerima satu pertanyaan pada setiap ronde untuk MVP.
-   Pertanyaan antartim dalam satu ronde harus berbeda.
-   Pertanyaan harus sesuai dengan tingkat kesulitan yang dipilih tim.
-   Pertanyaan yang sudah digunakan oleh suatu tim dalam room yang sama
    tidak boleh diberikan kembali kepada tim tersebut.
-   Sistem harus memeriksa ketersediaan soal sebelum ronde dimulai.
-   Jika bank soal tidak mencukupi, sistem memberi peringatan kepada
    moderator dan tidak memaksakan distribusi yang melanggar aturan.
-   Distribusi pertanyaan dilakukan secara aman di sisi server.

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

## 5.5 Pengiriman Jawaban

-   Setiap tim hanya memiliki satu jawaban final per ronde.
-   Hanya peserta yang ditetapkan sebagai perwakilan tim yang dapat
    mengirim jawaban.
-   Jawaban yang sudah dikirim tidak dapat diubah oleh peserta.
-   Pengiriman divalidasi di server berdasarkan keanggotaan tim, status
    ronde, batas waktu, dan status pengiriman sebelumnya.
-   Jika perwakilan terputus, moderator dapat menetapkan perwakilan
    pengganti sesuai kebijakan operasional.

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
-   Simpan hash token sesi peserta, bukan token mentah.
-   Kunci jawaban disimpan pada tabel privat yang tidak dapat dibaca
    langsung oleh peserta.
-   Skor hanya dapat ditulis oleh fungsi backend yang berwenang.
-   Peserta hanya dapat mengakses data room dan tim sesuai hak aksesnya.
-   Jangan mengirim kunci jawaban atau pertanyaan tim lain sebelum tahap
    review.

## 8.2 Performa dan Realtime

-   Perubahan status ronde, peserta, pengiriman jawaban, dan leaderboard
    diperbarui secara realtime.
-   Timer menggunakan timestamp server agar tidak bergantung pada jam
    perangkat.
-   Operasi distribusi soal dan pengiriman jawaban harus atomik untuk
    menghindari data ganda atau kondisi balapan (*race condition*).
-   UI harus tetap menampilkan status yang benar setelah refresh atau
    koneksi terputus sementara.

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

# 13. Asumsi dan Keputusan yang Masih Perlu Divalidasi

Hal-hal berikut menjadi keputusan terbuka sebelum implementasi penuh:

1.  Apakah peserta dapat berpindah tim setelah permainan dimulai?
2.  Apakah moderator boleh memaksa masuk ke tahap pengerjaan ketika
    masih ada tim yang belum memilih level?
3.  Jika moderator memaksa mulai, apakah tim yang belum memilih level
    otomatis mendapat level tertentu atau tidak memperoleh soal?
4.  Apakah jawaban kosong akibat timeout mendapat nol poin atau dapat
    diberi penalti?
5.  Apakah moderator dapat mengubah nilai setelah ronde masuk tahap
    review?
6.  Apakah satu akun moderator dapat mengelola beberapa organisasi?
7.  Apakah setiap organisasi nantinya memiliki bank soal dan identitas
    visual sendiri?
8.  Apakah room memiliki batas waktu atau otomatis kedaluwarsa?
9.  Apakah perwakilan tim dapat diganti di tengah ronde?

Keputusan tersebut sebaiknya ditetapkan sebelum skema database dan
aturan backend dianggap final.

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
  `created_at`   TIMESTAMPTZ   Waktu pembuatan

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
  `finished_at`                 TIMESTAMPTZ    Waktu selesai, nullable

## 15.3 `participants`

Menyimpan identitas peserta guest dalam sebuah room.

  Kolom                  Tipe          Keterangan
  ---------------------- ------------- -------------------------------------
  `id`                   UUID          PK
  `room_id`              UUID          FK ke `rooms.id`
  `display_name`         VARCHAR(80)   Nama tampilan
  `session_token_hash`   TEXT          Hash token sesi, bukan token mentah
  `is_connected`         BOOLEAN       Status koneksi terakhir
  `joined_at`            TIMESTAMPTZ   Waktu bergabung
  `last_seen_at`         TIMESTAMPTZ   Aktivitas terakhir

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
  `team_id`             UUID          FK ke `teams.id`
  `participant_id`      UUID          FK ke `participants.id`
  `is_representative`   BOOLEAN       Penanda perwakilan tim
  `joined_at`           TIMESTAMPTZ   Waktu masuk tim

## 15.6 `categories`

Menyimpan kategori materi administrasi.

  Kolom           Tipe           Keterangan
  --------------- -------------- -----------------
  `id`            UUID           PK
  `name`          VARCHAR(100)   Nama kategori
  `description`   TEXT           Deskripsi
  `created_at`    TIMESTAMPTZ    Waktu pembuatan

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

  `base_points`           INT                     Poin dasar

  `explanation`           TEXT                    Penjelasan jawaban

  `source_reference`      TEXT                    Referensi SOP/dokumen

  `rubric`                JSONB                   Rubrik penilaian,
                                                  terutama untuk
                                                  esai/studi kasus

  `is_active`             BOOLEAN                 Status aktif

  `created_by`            UUID                    FK ke `profiles.id`

  `created_at`            TIMESTAMPTZ             Waktu pembuatan

  `updated_at`            TIMESTAMPTZ             Waktu pembaruan
  -----------------------------------------------------------------------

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
  `question_id`     UUID          PK sekaligus FK ke `questions.id`
  `answer_data`     JSONB         Kunci jawaban sesuai tipe soal
  `grading_notes`   TEXT          Catatan penilaian internal
  `updated_at`      TIMESTAMPTZ   Waktu pembaruan

Tabel ini hanya boleh diakses oleh backend dan role yang berwenang.
Jangan memberikan akses SELECT langsung kepada peserta.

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
  `review_started_at`      TIMESTAMPTZ   Awal pembahasan
  `finished_at`            TIMESTAMPTZ   Waktu ronde selesai

## 15.11 `team_rounds`

Menyimpan status partisipasi dan pilihan tingkat kesulitan setiap tim
pada setiap ronde.

  Kolom              Tipe          Keterangan
  ------------------ ------------- --------------------------------------------------
  `id`               UUID          PK
  `round_id`         UUID          FK ke `rounds.id`
  `team_id`          UUID          FK ke `teams.id`
  `selected_level`   SMALLINT      Level 1--4
  `status`           ENUM          `selecting`, `answering`, `submitted`, `timeout`
  `selected_at`      TIMESTAMPTZ   Waktu memilih level
  `submitted_at`     TIMESTAMPTZ   Waktu mengirim jawaban
  `created_at`       TIMESTAMPTZ   Waktu pembuatan

## 15.12 `round_questions`

Menghubungkan pengerjaan tim dengan pertanyaan yang diterima.

  Kolom             Tipe          Keterangan
  ----------------- ------------- -----------------------------------
  `id`              UUID          PK
  `team_round_id`   UUID          FK ke `team_rounds.id`
  `question_id`     UUID          FK ke `questions.id`
  `sequence`        INT           Urutan soal; bernilai 1 untuk MVP
  `assigned_at`     TIMESTAMPTZ   Waktu distribusi

Constraint penting: `question_id` tidak boleh terduplikasi untuk tim
yang sama dalam room yang sama. Aturan ini perlu divalidasi melalui
transaksi backend atau tabel riwayat distribusi.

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

  `is_correct`            BOOLEAN                 Hasil otomatis,
                                                  nullable untuk
                                                  penilaian manual

  `score_awarded`         INT                     Nilai yang diberikan

  `feedback`              TEXT                    Umpan balik moderator

  `graded_by`             UUID                    FK ke `profiles.id`,
                                                  nullable

  `submitted_at`          TIMESTAMPTZ             Waktu pengiriman

  `graded_at`             TIMESTAMPTZ             Waktu penilaian
  -----------------------------------------------------------------------

## 15.14 `scores`

Mencatat perolehan skor tim per ronde.

  Kolom            Tipe          Keterangan
  ---------------- ------------- ----------------------
  `id`             UUID          PK
  `team_id`        UUID          FK ke `teams.id`
  `round_id`       UUID          FK ke `rounds.id`
  `base_points`    INT           Poin hasil penilaian
  `bonus_points`   INT           Bonus, default 0
  `total_points`   INT           Total poin ronde
  `created_at`     TIMESTAMPTZ   Waktu pencatatan

Untuk MVP, bonus poin dapat tetap bernilai 0. Batasi satu catatan skor
untuk kombinasi `team_id` dan `round_id`.

## 15.15 `room_events` (Opsional)

Menyimpan riwayat tindakan penting dalam room untuk audit dan pemulihan.

  Kolom                    Tipe          Keterangan
  ------------------------ ------------- -----------------------------------
  `id`                     UUID          PK
  `room_id`                UUID          FK ke `rooms.id`
  `actor_profile_id`       UUID          FK ke `profiles.id`, nullable
  `actor_participant_id`   UUID          FK ke `participants.id`, nullable
  `event_type`             VARCHAR(80)   Jenis tindakan
  `payload`                JSONB         Detail kejadian
  `created_at`             TIMESTAMPTZ   Waktu kejadian

Contoh event: room dibuat, peserta bergabung, tim diubah, ronde dimulai,
timer dijeda, jawaban dikirim, nilai diberikan, dan room diakhiri.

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

------------------------------------------------------------------------

# 17. ERD --- Mermaid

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

  `assign-team`                       Menambahkan peserta ke tim

  `set-representative`                Menetapkan perwakilan tim

  `start-round`                       Membuat ronde dan entri pengerjaan
                                      tim

  `select-difficulty`                 Menyimpan pilihan level tim

  `distribute-questions`              Memilih dan menetapkan soal unik
                                      sesuai level

  `start-answering`                   Membuka timer berdasarkan waktu
                                      server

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
  -----------------------------------------------------------------------

------------------------------------------------------------------------

**Akhir dokumen --- SOSMIN PRD & ERD v1.0**

Dokumen ini merupakan rancangan awal. Skema database, kebijakan RLS, dan
aturan operasional perlu divalidasi sebelum digunakan sebagai dasar
migration dan implementasi produksi.
