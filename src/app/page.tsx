import Link from "next/link";
import {
  ArrowRight,
  Crown,
  Lock,
  Play,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const features = [
  {
    icon: Crown,
    title: "Pilih level, ambil risiko",
    body: "Empat tingkat kesulitan dengan bobot poin berbeda. Strategi tim menentukan peluang menang.",
  },
  {
    icon: Timer,
    title: "Timer server yang adil",
    body: "Waktu dihitung dari timestamp server, bukan jam perangkat. Jeda dan lanjutkan tanpa kehilangan waktu.",
  },
  {
    icon: Trophy,
    title: "Leaderboard real-time",
    body: "Skor diperbarui otomatis setelah jawaban dinilai. Tidak ada hitungan manual di browser.",
  },
  {
    icon: Lock,
    title: "Kunci jawaban aman",
    body: "Kunci, rubrik, dan pembahasan disimpan terpisah dan baru terbuka pada tahap review.",
  },
];

const steps = [
  {
    number: "01",
    title: "Moderator membuat room",
    body: "Atur jumlah tim dan durasi, lalu bagikan kode 6 karakter kepada peserta.",
  },
  {
    number: "02",
    title: "Tim memilih level",
    body: "Setiap tim menentukan satu level per ronde. Soal dibagikan unik dan sesuai level.",
  },
  {
    number: "03",
    title: "Jawab sebelum waktu habis",
    body: "Hanya perwakilan tim yang mengirim jawaban final. Objektif dinilai otomatis.",
  },
  {
    number: "04",
    title: "Review dan juara",
    body: "Moderator menilai esai, membuka pembahasan, dan leaderboard menentukan pemenang.",
  },
];

export default function HomePage() {
  return (
    <main className="relative overflow-clip bg-white">
      <header className="sticky top-0 z-40 border-b border-line bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4">
          <Brand />
          <nav className="flex items-center gap-1.5 sm:gap-2">
            <Link href="#cara-kerja" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-ink-600 transition hover:bg-surface hover:text-ink-950 sm:inline-flex">
              Cara kerja
            </Link>
            <Link href="#fitur" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-ink-600 transition hover:bg-surface hover:text-ink-950 sm:inline-flex">
              Fitur
            </Link>
            <Link href="/join" className="btn-secondary btn-sm">
              Gabung
            </Link>
            <Link href="/moderator/login" className="btn-primary btn-sm">
              Masuk staf
            </Link>
          </nav>
        </div>
      </header>

      <section className="relative mx-auto w-full max-w-4xl px-5 pb-16 pt-14 text-center lg:pb-20 lg:pt-24">
        <div className="animate-in">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-600">
            <Zap className="h-3.5 w-3.5" /> Turnamen administrasi organisasi
          </span>

          <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-extrabold leading-[1.08] tracking-[-0.035em] text-ink-950 sm:text-5xl sm:leading-[1.05] xl:text-6xl">
            Belajar administrasi
            <span className="block">
              lewat{" "}
              <span className="relative text-brand-500 sm:whitespace-nowrap">
                pertarungan cerdas.
                <svg
                  aria-hidden
                  viewBox="0 0 320 12"
                  className="absolute -bottom-1.5 left-0 hidden h-2.5 w-full text-brand-200 sm:block"
                  preserveAspectRatio="none"
                >
                  <path d="M2 9C86 3 222 2 318 7" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" />
                </svg>
              </span>
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-[15px] leading-relaxed text-ink-600 sm:text-lg">
            SOSMIN adalah game show berbasis tim untuk menguji pemahaman
            surat-menyurat, LPJ, SOP, keuangan, dan tata kelola organisasi.
            Pilih level, kunci jawaban, dan rebut puncak leaderboard.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/join" className="btn-primary px-6 py-3 text-[15px]">
              Gabung permainan <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/moderator/login" className="btn-secondary px-6 py-3 text-[15px]">
              Kelola room
            </Link>
          </div>

          {!isSupabaseConfigured && (
            <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-800">
              <strong>Mode setup.</strong> Supabase belum dikonfigurasi. Isi{" "}
              <code className="mx-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs">
                NEXT_PUBLIC_SUPABASE_URL
              </code>
              dan{" "}
              <code className="mx-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>
              — lokal lewat <code className="text-xs">.env.local</code>, di Vercel lewat
              Project Settings → Environment Variables, lalu <strong>redeploy</strong>.
            </div>
          )}
        </div>
      </section>

      <section id="fitur" className="mx-auto w-full max-w-6xl px-5 py-20">
        <div className="mb-10 max-w-2xl">
          <p className="eyebrow">Kenapa SOSMIN</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.025em] text-ink-950 sm:text-4xl">
            Adil, cepat, dan tidak bisa diakali dari browser.
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="card group p-5 transition duration-200 hover:-translate-y-1 hover:border-brand-200 hover:shadow-[0_24px_48px_-32px_rgba(255,23,68,0.45)]"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-500 transition group-hover:bg-brand-500 group-hover:text-white">
                <feature.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-bold text-ink-950">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="cara-kerja" className="border-y border-line bg-surface/70">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <div className="lg:sticky lg:top-24">
            <p className="eyebrow">Alur permainan</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.025em] text-ink-950 sm:text-4xl">
              Empat langkah dari lobby ke podium.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-500">
              Semua state tersimpan di database. Refresh, koneksi putus, atau ganti
              perangkat tidak menghilangkan posisi permainan.
            </p>
            <Link href="/join" className="btn-primary mt-6">
              Mulai sebagai peserta <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {steps.map((step) => (
              <div key={step.number} className="card p-5">
                <div className="flex items-center justify-between">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-500 text-[11px] font-extrabold text-white">
                    {step.number}
                  </span>
                  {step.number === "04" && <Trophy className="h-5 w-5 text-brand-500" />}
                </div>
                <h3 className="mt-4 font-bold text-ink-950">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 py-20">
        <div className="relative overflow-hidden rounded-3xl bg-brand-500 px-6 py-12 text-white sm:px-12">
          <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/15" />
          <div aria-hidden className="absolute -bottom-28 left-1/3 h-64 w-64 rounded-full border border-white/10" />
          <div className="relative flex flex-wrap items-center justify-between gap-8">
            <div className="max-w-xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-white/70">
                Siap memulai?
              </p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
                Bawa turnamen administrasi ke ruangan Anda.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/80">
                Buat room dalam hitungan detik, bagikan kode, dan biarkan leaderboard
                bekerja.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/join"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-brand-600 transition hover:bg-brand-50"
              >
                <Play className="h-4 w-4" /> Gabung sekarang
              </Link>
              <Link
                href="/moderator/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/35 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Masuk staf <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-xs text-ink-400 sm:flex-row">
          <p className="font-semibold">SOSMIN · Game show administrasi organisasi</p>
          <div className="flex items-center gap-5">
            <Link href="/join" className="font-semibold transition hover:text-ink-950">
              Gabung
            </Link>
            <Link href="/moderator/login" className="font-semibold transition hover:text-ink-950">
              Staf
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
