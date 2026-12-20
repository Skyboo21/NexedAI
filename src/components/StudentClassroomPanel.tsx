"use client";

import {
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Lock,
  LogOut,
  Plus,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ClassroomSummary, InterventionItem } from "../lib/server/monitoringDb";
import StudentAssignmentsSection from "./StudentAssignmentsSection";

interface StudentClassroomPanelProps {
  view?: "full" | "classroom" | "independent";
}

export default function StudentClassroomPanel({ view = "full" }: StudentClassroomPanelProps) {
  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>([]);
  const [interventions, setInterventions] = useState<InterventionItem[]>([]);
  const [classCode, setClassCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [clsRes, invRes] = await Promise.all([
        fetch("/api/mahasiswa/classrooms", { cache: "no-store" }),
        fetch("/api/interventions", { cache: "no-store" }),
      ]);
      if (clsRes.ok) {
        const clsJson = (await clsRes.json()) as { success: boolean; data?: ClassroomSummary[] };
        if (clsJson.success && Array.isArray(clsJson.data)) {
          setClassrooms(clsJson.data);
        }
      }
      if (invRes.ok) {
        const invJson = (await invRes.json()) as { success: boolean; data?: InterventionItem[] };
        if (invJson.success && Array.isArray(invJson.data)) {
          setInterventions(invJson.data);
        }
      }
    } catch {
      // silent fallback
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classCode.trim()) return;
    setIsJoining(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/mahasiswa/classrooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: classCode.trim() }),
      });
      const json = (await res.json()) as { success: boolean; message?: string };
      if (res.ok && json.success) {
        setClassCode("");
        setFeedback({ type: "ok", text: json.message || "Berhasil bergabung ke kelas!" });
        await loadData();
      } else {
        setFeedback({ type: "err", text: json.message || "Kode kelas tidak ditemukan." });
      }
    } catch {
      setFeedback({ type: "err", text: "Gagal terhubung ke server." });
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeaveClass = async (classroomId: string) => {
    await fetch(`/api/mahasiswa/classrooms?classroomId=${encodeURIComponent(classroomId)}`, {
      method: "DELETE",
    });
    await loadData();
  };

  const handleMarkInterventionDone = async (id: string) => {
    setInterventions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: "Selesai Ditinjau" } : item)),
    );
    await fetch("/api/interventions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "Selesai Ditinjau" }),
    });
  };

  const activeInterventions = interventions.filter((i) => i.status !== "Selesai Ditinjau");

  return (
    <div className="space-y-5">
      {/* Banner Intervensi / Catatan dari Dosen */}
      {view !== "independent" && activeInterventions.length > 0 && (
        <div className="bg-white dark:bg-[#111113] rounded-3xl p-6 border border-amber-500/30 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="text-sm font-semibold text-black dark:text-white">
                Catatan &amp; Arahan dari Dosen ({activeInterventions.length})
              </h3>
            </div>
            <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
              Perlu Tindak Lanjut
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeInterventions.map((inv) => (
              <div
                key={inv.id}
                className="p-4 rounded-2xl bg-[#FAFAFA] dark:bg-neutral-900 border border-black/8 dark:border-white/10 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                      {inv.type}
                    </span>
                    <span className="text-neutral-500 dark:text-neutral-400">
                      {inv.classroomName || inv.dosenName}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-800 dark:text-neutral-200 leading-relaxed">
                    {inv.message}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-black/6 dark:border-white/10">
                  <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                    Dari: {inv.dosenName}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMarkInterventionDone(inv.id)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-black dark:bg-white text-white dark:text-black text-[11px] font-medium cursor-pointer hover:opacity-90"
                  >
                    <Check className="w-3 h-3" />
                    <span>Tandai Selesai</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pemisahan Ruang Kelas vs Belajar Mandiri */}
      <div className={`grid grid-cols-1 ${view === "full" ? "lg:grid-cols-3" : ""} gap-5`}>
        {/* Kiri: Ruang Kelas Saya (Terpantau Dosen) */}
        {view !== "independent" && (
          <div
            id="ruang-kelas"
            className={`scroll-mt-24 ${view === "full" ? "lg:col-span-2" : ""} bg-white dark:bg-[#111113] rounded-3xl p-6 border border-black/8 dark:border-white/10 shadow-xs space-y-4`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-black dark:text-white" />
                  <h3 className="text-sm font-semibold text-black dark:text-white">
                    Ruang Kelas Saya (Terpantau Dosen)
                  </h3>
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Hanya progres pada modul resmi kelas yang dibagikan ke dosen pengampu.
                </p>
              </div>

              <form onSubmit={handleJoinClass} className="flex items-center gap-2">
                <input
                  type="text"
                  value={classCode}
                  onChange={(e) => setClassCode(e.target.value)}
                  placeholder="Kode Kelas (mis. ALGO-1234)"
                  className="px-3.5 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs font-mono text-black dark:text-white placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white w-48"
                />
                <button
                  type="submit"
                  disabled={isJoining}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-medium cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isJoining ? "..." : "Gabung"}</span>
                </button>
              </form>
            </div>

            {feedback && (
              <p
                className={`text-xs font-medium ${
                  feedback.type === "ok"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {feedback.text}
              </p>
            )}

            {classrooms.length === 0 ? (
              <div className="p-5 rounded-2xl bg-[#FAFAFA] dark:bg-neutral-900/70 border border-dashed border-black/15 dark:border-white/15 text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-neutral-400 shrink-0" />
                <span>
                  Anda belum bergabung ke kelas mana pun. Saat ini Anda berada dalam mode{" "}
                  <strong className="text-black dark:text-white">Belajar Mandiri (Privat)</strong>.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                {classrooms.map((cls) => (
                  <div
                    key={cls.id}
                    className="p-4 rounded-2xl bg-[#FAFAFA] dark:bg-neutral-900 border border-black/8 dark:border-white/10 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-black dark:text-white">
                            {cls.name}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-neutral-600 dark:text-neutral-300">
                            {cls.code}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                          Pengajar: {cls.dosenName || "Dosen Pengampu"} • {cls.moduleCount} Modul
                          Kelas
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLeaveClass(cls.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="Keluar dari kelas ini"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>Keluar</span>
                      </button>
                    </div>

                    {cls.modules.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {cls.modules.map((mod) => (
                          <Link
                            key={mod.id}
                            href="/modul"
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-[11px] font-medium text-black dark:text-neutral-200 hover:border-black/30 dark:hover:border-white/30 transition-colors"
                          >
                            <BookOpen className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                            <span>{mod.moduleTitle}</span>
                          </Link>
                        ))}
                      </div>
                    )}

                    {cls.materials && cls.materials.length > 0 && (
                      <div className="pt-2 border-t border-black/6 dark:border-white/10 space-y-2">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                          Materi File dari Dosen ({cls.materials.length})
                        </div>
                        <div className="space-y-1.5">
                          {cls.materials.map((mat) => {
                            const canPreviewInline =
                              mat.mimeType === "application/pdf" ||
                              mat.mimeType.startsWith("image/") ||
                              mat.mimeType.startsWith("text/");
                            return (
                              <div
                                key={mat.id}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-neutral-800/80 border border-black/8 dark:border-white/10 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="font-medium text-black dark:text-white truncate">
                                      {mat.title}
                                    </div>
                                    <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                                      {mat.fileName} • {(mat.fileSize / 1024).toFixed(1)} KB
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                                  <Link
                                    href={`/ruang-kelas/materi/${mat.id}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium transition-colors"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>Belajar Adaptif</span>
                                  </Link>
                                  {canPreviewInline && (
                                    <a
                                      href={`/api/materials/${mat.id}/download`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-[11px] font-medium text-black dark:text-white hover:opacity-80"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>Buka</span>
                                    </a>
                                  )}
                                  <a
                                    href={`/api/materials/${mat.id}/download?download=1`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black dark:bg-white text-white dark:text-black text-[11px] font-medium hover:opacity-90"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Unduh</span>
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <StudentAssignmentsSection classroomId={cls.id} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Kanan: Belajar Mandiri (Privat) */}
        {view !== "classroom" && (
          <div
            id="belajar-mandiri"
            className="scroll-mt-24 bg-white dark:bg-[#111113] rounded-3xl p-6 border border-black/8 dark:border-white/10 shadow-xs flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  <Lock className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Ruang Privat</span>
                </span>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                  Tidak Dipantau
                </span>
              </div>
              <h3 className="text-sm font-semibold text-black dark:text-white">
                Belajar Mandiri &amp; Eksplorasi Bebas
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Unggah PDF pribadi, diskusi di luar mata kuliah, atau pelajari topik tambahan dengan
                AI Tutor. Riwayat belajar pribadi tidak akan terlihat oleh dosen.
              </p>
            </div>

            <Link
              href="/modul"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white border border-black/10 dark:border-white/10 text-xs font-medium transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Buka Studio Modul Pribadi</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
