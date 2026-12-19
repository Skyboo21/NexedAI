import { ArrowLeft, GraduationCap } from "lucide-react";
import Link from "next/link";
import StudentClassroomPanel from "../../../src/components/StudentClassroomPanel";
import ThemeToggle from "../../../src/components/ThemeToggle";

export const metadata = {
  title: "Ruang Kelas Saya | NexedAI - Portal Mahasiswa",
  description: "Kelola kelas yang diikuti dengan Kode Kelas dan pantau arahan dari dosen pengampu.",
};

export default function RuangKelasPage() {
  return (
    <div className="bg-[#FAFAFA] dark:bg-[#09090B] text-black dark:text-white min-h-screen flex flex-col font-['Inter',sans-serif] antialiased transition-colors duration-200">
      <header className="bg-white/90 dark:bg-[#0B0B0D]/90 backdrop-blur-md border-b border-black/8 dark:border-white/10 sticky top-0 z-20 px-6 py-4 transition-colors">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              <span>Portal Mahasiswa</span>
              <span className="text-neutral-300 dark:text-neutral-700">/</span>
              <span className="text-black dark:text-white font-semibold">Ruang Kelas</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-light text-black dark:text-white tracking-tight flex items-center gap-2.5">
              <GraduationCap className="w-5 h-5 text-black dark:text-white shrink-0" />
              <span>Ruang Kelas &amp; Modul Terpantau Dosen</span>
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
        <StudentClassroomPanel view="classroom" />
      </main>
    </div>
  );
}
