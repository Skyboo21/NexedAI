import { ArrowLeft, BookOpen, Lock, Network } from "lucide-react";
import Link from "next/link";
import NexedFormEntryModule from "../../../src/components/NexedFormEntryModule";
import StudentClassroomPanel from "../../../src/components/StudentClassroomPanel";
import TaskTodoList from "../../../src/components/TaskTodoList";
import ThemeToggle from "../../../src/components/ThemeToggle";

export const metadata = {
  title: "Belajar Mandiri | NexedAI - Portal Mahasiswa",
  description: "Ruang belajar privat mahasiswa di luar modul kelas—tidak dipantau oleh dosen.",
};

export default function BelajarMandiriPage() {
  return (
    <div className="bg-[#FAFAFA] dark:bg-[#09090B] text-black dark:text-white min-h-screen flex flex-col font-['Inter',sans-serif] antialiased transition-colors duration-200">
      <header className="bg-white/90 dark:bg-[#0B0B0D]/90 backdrop-blur-md border-b border-black/8 dark:border-white/10 sticky top-0 z-20 px-6 py-4 transition-colors">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              <span>Portal Mahasiswa</span>
              <span className="text-neutral-300 dark:text-neutral-700">/</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                Privat &amp; Mandiri
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-light text-black dark:text-white tracking-tight flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Ruang Belajar Mandiri (Privat)</span>
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white px-4 py-2 rounded-full border border-black/10 dark:border-white/10 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Beranda</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 w-full space-y-6">
        <StudentClassroomPanel view="independent" />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Link
            href="/modul"
            className="p-6 bg-white dark:bg-[#111113] rounded-3xl border border-black/8 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25 transition-all flex items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                AI Module Studio
              </span>
              <h2 className="text-base font-medium text-black dark:text-white">
                Upload PDF &amp; Materi Pribadi
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Buat ringkasan, peta konsep, kuis, dan tanya AI Tutor secara privat.
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-black dark:text-white" />
            </div>
          </Link>

          <Link
            href="/peta-belajar"
            className="p-6 bg-white dark:bg-[#111113] rounded-3xl border border-black/8 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25 transition-all flex items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Mindmap &amp; Skill Tree
              </span>
              <h2 className="text-base font-medium text-black dark:text-white">
                Jelajahi Peta Belajar Mandiri
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Visualisasikan alur pemahaman topik pilihan Anda sendiri.
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 flex items-center justify-center shrink-0">
              <Network className="w-5 h-5 text-black dark:text-white" />
            </div>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <NexedFormEntryModule />
          <TaskTodoList />
        </div>
      </main>
    </div>
  );
}
