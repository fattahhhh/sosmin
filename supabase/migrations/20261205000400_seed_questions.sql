-- =============================================================================
-- SOSMIN — 04. Seed categories + demo question bank
-- Safe to re-run: seeds only when public.questions is empty.
-- =============================================================================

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

do $$
declare
  v_sekretariat uuid;
  v_keuangan uuid;
  v_sop uuid;
  v_item jsonb;
  v_q uuid;
  v_opt record;
  v_options jsonb := '[
    {"lvl":1,"mark":"A","t":"Apa fungsi utama surat dinas dalam organisasi?","o":["Alat komunikasi resmi tertulis","Bukti kepemilikan aset","Dokumen rahasia pribadi","Catatan pengeluaran kas"]},
    {"lvl":1,"mark":"B","t":"Bagian surat dinas yang menyatakan maksud dan tujuan disebut?","o":["Kepala surat","Isi surat","Tembusan","Lampiran"]},
    {"lvl":1,"mark":"C","t":"Apa yang dimaksud dengan arsip?","o":["Dokumen yang sudah dibuang","Kumpulan soal ujian","Rekaman kegiatan yang disimpan teratur","Daftar hadir rapat"]},
    {"lvl":1,"mark":"A","t":"Dokumen yang mencatat jalannya rapat disebut?","o":["Notulensi","Proposal","LPJ","Kuitansi"]},
    {"lvl":1,"mark":"D","t":"LPJ merupakan singkatan dari?","o":["Laporan Pengeluaran Jalan","Lembar Pertanggungjawaban","Laporan Pemasukan Jangka","Laporan Pertanggungjawaban"]},
    {"lvl":2,"mark":"B","t":"Penulisan tanggal surat resmi yang lazim di Indonesia adalah?","o":["2026/12/05","5 Desember 2026","December 5, 2026","05-12-26"]},
    {"lvl":2,"mark":"A","t":"Ciri notulensi rapat yang baik adalah?","o":["Memuat keputusan, tindak lanjut, dan penanggung jawab","Hanya berisi daftar hadir","Ditulis setelah kegiatan selesai","Tanpa tanggal dan tempat"]},
    {"lvl":2,"mark":"C","t":"Urutan yang tepat dalam proposal kegiatan adalah?","o":["Anggaran, latar belakang, penutup","Penutup, anggaran, latar belakang","Latar belakang, kegiatan, anggaran","Kegiatan, penutup, latar belakang"]},
    {"lvl":2,"mark":"B","t":"Dokumen yang menjadi bukti pengeluaran kas adalah?","o":["Proposal","Kuitansi","Notulensi","Surat tugas"]},
    {"lvl":2,"mark":"D","t":"Prinsip utama penyusunan SOP adalah?","o":["Dibuat sepihak oleh pimpinan","Sesuai keinginan pelaksana","Tidak perlu evaluasi","Jelas, ringkas, dan dapat dijalankan"]},
    {"lvl":3,"mark":"B","t":"Surat masuk tanpa nomor agenda sebaiknya ditangani dengan cara?","o":["Langsung dibuang","Dicatat pada lembar disposisi dan diberi nomor agenda","Diserahkan tanpa catatan","Disimpan tanpa identitas"]},
    {"lvl":3,"mark":"A","t":"Jika LPJ tidak balance, langkah pertama yang tepat adalah?","o":["Menelusuri bukti transaksi dan rekonsiliasi","Menghapus selisih dari laporan","Mengganti bendahara","Menunda laporan tanpa batas"]},
    {"lvl":3,"mark":"C","t":"SOP tidak dijalankan oleh sebagian anggota. Solusi paling tepat adalah?","o":["Menghapus SOP","Membiarkan karena kebiasaan","Sosialisasi ulang dan evaluasi kepatuhan","Menambah jumlah anggota"]},
    {"lvl":3,"mark":"B","t":"Perbedaan arsip aktif dan inaktif terletak pada?","o":["Warna map","Frekuensi penggunaan dalam kegiatan sehari-hari","Jumlah halaman","Nama pencipta arsip"]},
    {"lvl":3,"mark":"D","t":"Proposal kegiatan ditolak karena anggaran tidak rinci. Perbaikan yang tepat?","o":["Menambah kegiatan lain","Mengurangi seluruh anggaran","Mengganti judul proposal","Menyusun rincian biaya per item dan justifikasinya"]},
    {"lvl":4,"mark":"A","t":"Kasus kebocoran data arsip terjadi. Langkah pertama yang tepat?","o":["Mengisolasi akses dan menelusuri jejak akses","Mengumumkan ke media sosial","Menghapus seluruh arsip","Menunggu instruksi tanpa tindakan"]},
    {"lvl":4,"mark":"C","t":"Dua kegiatan penting berbenturan jadwal. Keputusan terbaik adalah?","o":["Membatalkan keduanya","Menjalankan keduanya tanpa koordinasi","Menganalisis prioritas, sumber daya, dan dampak","Menyerahkan keputusan kepada peserta"]},
    {"lvl":4,"mark":"B","t":"Audit keuangan menemukan selisih kecil yang berulang. Tindakan paling tepat?","o":["Mengabaikan karena kecil","Menganalisis pola, memperbaiki kontrol internal, dan mendokumentasikan","Mengganti seluruh staf keuangan","Menutup laporan"]},
    {"lvl":4,"mark":"D","t":"Pendekatan terbaik saat merestrukturisasi SOP organisasi adalah?","o":["Mengganti seluruh SOP sekaligus tanpa uji","Menyalin SOP organisasi lain","Menghapus SOP lama tanpa arsip","Pemetaan proses, uji coba terbatas, lalu evaluasi"]},
    {"lvl":4,"mark":"A","t":"Organisasi menghadapi krisis reputasi. Langkah komunikasi awal yang tepat?","o":["Menyampaikan fakta, permintaan maaf, dan rencana perbaikan","Menyembunyikan masalah","Menyalahkan pihak lain","Menunggu masalah mereda sendiri"]}
  ]'::jsonb;
  v_essay jsonb := '[
    {"lvl":3,"t":"Jelaskan langkah-langkah menyusun LPJ kegiatan yang baik dan sebutkan bukti pendukung yang wajib dilampirkan."},
    {"lvl":4,"t":"Sebuah organisasi mengalami keterlambatan arsip dan kehilangan dokumen penting. Rancang perbaikan tata kelola arsip jangka pendek dan jangka panjang."}
  ]'::jsonb;
begin
  if exists (select 1 from public.questions) then
    return;
  end if;

  select id into v_sekretariat from public.categories where name = 'Kesekretariatan';
  select id into v_keuangan from public.categories where name = 'Keuangan';
  select id into v_sop from public.categories where name = 'SOP';

  for v_item in select * from jsonb_array_elements(v_options) loop
    insert into public.questions
      (category_id, question_text, question_type, difficulty_level, base_points)
    values (
      v_sekretariat,
      v_item->>'t',
      'multiple_choice',
      (v_item->>'lvl')::int,
      case (v_item->>'lvl')::int
        when 1 then 100 when 2 then 200 when 3 then 300 else 500 end
    )
    returning id into v_q;

    for v_opt in
      select value as text, ordinality as idx
      from jsonb_array_elements_text(v_item->'o') with ordinality
    loop
      insert into public.question_options
        (question_id, option_label, option_text, sort_order)
      values (
        v_q,
        chr(64 + v_opt.idx::int),
        v_opt.text,
        v_opt.idx
      );
    end loop;

    insert into public.question_answer_keys
      (question_id, answer_data, explanation, source_reference)
    values (
      v_q,
      jsonb_build_object('option_label', v_item->>'mark'),
      'Jawaban benar: ' || (v_item->>'mark') || '.',
      'Modul administrasi organisasi'
    );
  end loop;

  for v_item in select * from jsonb_array_elements(v_essay) loop
    insert into public.questions
      (category_id, question_text, question_type, difficulty_level, base_points)
    values (
      v_sop,
      v_item->>'t',
      'essay',
      (v_item->>'lvl')::int,
      case (v_item->>'lvl')::int when 3 then 300 else 500 end
    )
    returning id into v_q;

    insert into public.question_answer_keys
      (question_id, answer_data, explanation, source_reference, rubric)
    values (
      v_q,
      jsonb_build_object(
        'sample_answer', 'Jawaban ideal memuat langkah yang runtut, bukti pendukung, dan mekanisme evaluasi.',
        'expected_keywords', jsonb_build_array('langkah', 'bukti', 'evaluasi')
      ),
      'Nilailah kelengkapan langkah, ketepatan bukti, dan kualitas evaluasi.',
      'Modul administrasi organisasi',
      jsonb_build_object('criteria', jsonb_build_array(
        jsonb_build_object('key', 'kelengkapan', 'label', 'Kelengkapan langkah', 'max', 40),
        jsonb_build_object('key', 'bukti', 'label', 'Bukti pendukung', 'max', 30),
        jsonb_build_object('key', 'evaluasi', 'label', 'Evaluasi dan tindak lanjut', 'max', 30)
      ))
    );
  end loop;
end;
$$;
