// src/views/StudentDashboard.tsx
"use client";

import { motion } from "framer-motion";
import { ArrowRight, Award, Flame, History, Target } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import NexedDashboardModule from "../components/NexedDashboardModule";
import NexedFormEntryModule from "../components/NexedFormEntryModule";
import NexedLeaderboard from "../components/NexedLeaderboard";
import StudentClassroomPanel from "../components/StudentClassroomPanel";
import TaskTodoList from "../components/TaskTodoList";
import ThemeToggle from "../components/ThemeToggle";
import { getCompletedModulesCount, getTotalUserXp, onProgressUpdate } from "../lib/progressStorage";
import { useAuthStore } from "../store/authStore";

interface TopBadge {
  title: string;
  tier: string;
}

export default function StudentDashboard() {
  const { user } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  const [totalXp, setTotalXp] = useState<number>(225);
  const [completedCount, setCompletedCount] = useState<number>(2);
  const [streakDays, setStreakDays] = useState<number>(12);
  const [weeklyXp, setWeeklyXp] = useState<number>(35);
  const [userLevel, setUserLevel] = useState<string>("Level 3 • Praktikan Terampil");
  const [topBadge, setTopBadge] = useState<TopBadge>({
    title: "Algo Master",
    tier: "Gold Tier",
  });

  const fetchLiveGamificationStats = async () => {
    try {
      const [statsRes, badgesRes] = await Promise.all([
        fetch("/api/activities/stats"),
        fetch("/api/gamification/badges"),
      ]);

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        if (statsData.stats) {
          if (statsData.stats.streakDays) setStreakDays(statsData.stats.streakDays);
          if (statsData.stats.weeklyXp) setWeeklyXp(statsData.stats.weeklyXp);
          if (statsData.stats.level) setUserLevel(statsData.stats.level);
          if (statsData.stats.totalXp) setTotalXp(statsData.stats.totalXp);
        }
      }

      if (badgesRes.ok) {
        const badgesData = await badgesRes.json();
        if (Array.isArray(badgesData.data)) {
          const unlocked = badgesData.data.filter((b: { unlocked: boolean }) => b.unlocked);
          if (unlocked.length > 0) {
            const first = unlocked[0];
            setTopBadge({
              title: first.title,
              tier: `${first.tier} Tier`,
            });
          }
        }
      }
    } catch {
      // safe fallback
    }
  };

  // Sync with persistent progress storage & backend database
  useEffect(() => {
    setMounted(true);
    setTotalXp(getTotalUserXp());
    setCompletedCount(getCompletedModulesCount());
    fetchLiveGamificationStats();

    const unsubscribe = onProgressUpdate(() => {
      setTotalXp(getTotalUserXp());
      setCompletedCount(getCompletedModulesCount());
      fetchLiveGamificationStats();
    });

    return unsubscribe;
  }, []);

  // Role guard redirect
  useEffect(() => {
    if (user?.role && user.role !== "mahasiswa") {
      if (user.role === "dosen") {
        router.push("/dosen-dashboard");
      } else if (user.role === "admin") {
        router.push("/admin-dashboard");
      }
    }
  }, [user, router]);

  const activeUser = (mounted ? user : null) ?? {
    email: "mahasiswa@nexed.ai",
    role: "mahasiswa" as const,
    name: "Muhammad Hariz",
  };

  return (
    <div className="bg-[#FAFAFA] dark:bg-[#09090B] text-black dark:text-white min-h-screen flex flex-col font-['Inter',sans-serif] antialiased transition-colors duration-200">
      {/* Top Header Bar */}
      <header className="bg-white/90 dark:bg-[#0B0B0D]/90 backdrop-blur-md border-b border-black/8 dark:border-white/10 sticky top-0 z-20 px-6 py-4 transition-colors">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              <span>Portal Akademik Mahasiswa</span>
              <span className="text-black/20 dark:text-white/20">/</span>
              <span className="text-black dark:text-white font-semibold">D3 TI SV UNS</span>
            </div>
            <h1
              suppressHydrationWarning
              className="text-xl sm:text-2xl font-light text-black dark:text-white tracking-tight"
            >
              Selamat Datang, {activeUser.name || activeUser.email.split("@")[0]}
            </h1>
          </div>

          <div className="flex items-center space-x-2.5 w-full sm:w-auto justify-end flex-wrap">
            <ThemeToggle compact />
            <Link
              href="/riwayat"
              className="inline-flex items-center space-x-1.5 text-xs font-medium bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white px-4 py-2.5 rounded-full border border-black/10 dark:border-white/10 transition-all cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-black dark:text-white" />
              <span>Riwayat Aktivitas</span>
            </Link>
            <Link
              href="/modul"
              className="inline-flex items-center space-x-2 text-xs sm:text-sm font-medium bg-black dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-black px-5 py-2.5 rounded-full transition-all cursor-pointer shadow-xs"
            >
              <span>Buka Silabus Modul</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Bento Grid Container */}
      <div className="max-w-7xl mx-auto px-6 py-8 w-full space-y-6">
        {/* Bento Grid 4-Kolom Responsif */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* CARD 1 (Span 2x1 - Welcome Hero): Sapaan, level, target semester, CTA */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="md:col-span-2 lg:col-span-2 bg-white dark:bg-[#111113] rounded-3xl p-6 sm:p-8 border border-black/8 dark:border-white/10 shadow-xs hover:border-black/20 dark:hover:border-white/20 transition-all duration-300 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-white border border-black/10 dark:border-white/10 font-mono text-xs px-3 py-1 rounded-full">
                  {userLevel}
                </span>
                <span className="bg-[#F4F4F6] dark:bg-neutral-900 text-black/70 dark:text-neutral-300 border border-black/10 dark:border-white/10 font-mono text-xs px-3 py-1 rounded-full">
                  Semester 4 • TI SV UNS
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-light text-black dark:text-white tracking-tight">
                Studio Praktikum Algoritma & Pemrograman
              </h2>
              <p className="text-neutral-600 text-xs sm:text-sm leading-relaxed">
                Pantau capaian praktikum mingguan, eksplorasi modul terstruktur, dan jalankan
                simulasi penguatan logika komputasi untuk menguasai standar kompetensi kurikulum D3
                Teknik Informatika.
              </p>
            </div>

            <div className="pt-6 mt-4 border-t border-black/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-neutral-500 font-normal flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Target Berjalan:</span>
                <span className="text-black font-semibold">
                  {completedCount} dari 5 Modul Tuntas
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/riwayat"
                  className="inline-flex items-center justify-center space-x-1.5 text-xs font-medium bg-[#F4F4F6] hover:bg-neutral-200 text-black px-4 py-2 rounded-full border border-black/10 transition-colors"
                >
                  <History className="w-3 h-3" />
                  <span>Lihat Log Telemetri</span>
                </Link>
                <Link
                  href="/modul"
                  className="inline-flex items-center justify-center space-x-2 text-xs font-medium bg-black hover:bg-neutral-800 text-white px-5 py-2.5 rounded-full transition-all cursor-pointer shadow-xs"
                >
                  <span>Buka Modul Belajar</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>

          {/* CARD 2 (Span 1x1 - XP & Streak): Total akumulasi XP, badge aktif, streak */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05 }}
            className="bg-white dark:bg-[#111113] rounded-3xl p-6 border border-black/8 dark:border-white/10 shadow-xs hover:border-black/20 dark:hover:border-white/20 transition-all duration-300 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-neutral-500 dark:text-neutral-400 font-mono text-xs uppercase tracking-wider">
                  Total Pengalaman
                </span>
                <span className="bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-white border border-black/10 dark:border-white/10 font-medium text-[11px] px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{streakDays} Hari Streak</span>
                </span>
              </div>
              <div className="text-3xl font-light tracking-tight text-black dark:text-white mt-1 font-mono">
                {totalXp} XP
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 font-medium">
                +{weeklyXp} XP minggu ini
              </p>
            </div>

            <div className="pt-4 border-t border-black/5 dark:border-white/10 mt-4 space-y-1.5">
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-medium">
                Lencana Utama Aktif:
              </div>
              <div className="flex items-center gap-2.5 bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 p-3 rounded-2xl">
                <div className="w-8 h-8 rounded-xl bg-amber-100/70 dark:bg-amber-500/20 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-black dark:text-white truncate">
                    {topBadge.title}
                  </p>
                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono">
                    Tingkat Lanjut ({topBadge.tier})
                  </span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* CARD 3 (Span 1x1 - Prioritas Penguatan Materi): Rekomendasi materi terfokus */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="bg-white dark:bg-[#111113] rounded-3xl p-6 border border-black/8 dark:border-white/10 shadow-xs hover:border-black/20 dark:hover:border-white/20 transition-all duration-300 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-neutral-500 dark:text-neutral-400 font-mono text-xs uppercase tracking-wider">
                  Prioritas Materi
                </span>
                <span className="bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-white border border-black/10 dark:border-white/10 font-medium text-[11px] px-2.5 py-0.5 rounded-full">
                  Perlu Penguatan
                </span>
              </div>
              <div className="text-lg font-light text-black dark:text-white tracking-tight mt-1">
                Pengulangan & Iterasi
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 leading-relaxed">
                Akurasi logika nested loop berada di 64%. Coba latihan pengulangan terpandu sebelum
                responsi praktikum.
              </p>
            </div>

            <div className="pt-4 border-t border-black/5 dark:border-white/10 mt-4">
              <Link
                href="/modul/3"
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white border border-black/10 dark:border-white/10 py-2.5 px-4 rounded-full transition-colors text-center"
              >
                <span>Mulai Penguatan Topik</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </motion.div>

          {/* CARD 4 (Span 2x2 - Peta Belajar Adaptif Interaktif) */}
          <div className="md:col-span-2 lg:col-span-2 lg:row-span-2">
            <NexedDashboardModule />
          </div>

          {/* CARD 5 (Span 2x2 - Target Planner & Input Mandiri Zod) */}
          <div className="md:col-span-2 lg:col-span-2 flex flex-col gap-5">
            <NexedFormEntryModule />
            <TaskTodoList />
          </div>

          {/* CARD 6 (Span 4 - Ringkasan Ruang Kelas & Intervensi Dosen) */}
          <div className="col-span-1 md:col-span-2 lg:col-span-4">
            <StudentClassroomPanel view="classroom" />
          </div>

          {/* CARD 7 (Span 4 - Leaderboard Widget) */}
          <div className="col-span-1 md:col-span-2 lg:col-span-4">
            <NexedLeaderboard />
          </div>
        </div>
      </div>
    </div>
  );
}
