// src/views/DosenDashboard.tsx
"use client";

import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import ClassroomAssignmentsModal from "../components/ClassroomAssignmentsModal";
import NexedStudentLogModal from "../components/NexedStudentLogModal";
import ThemeToggle from "../components/ThemeToggle";
import { LEARNING_TOPICS } from "../data/learningTopics";
import type {
  ClassroomSummary,
  DosenMonitoringResponse,
  MonitoredStudentRow,
} from "../lib/server/monitoringDb";
import { useAuthStore } from "../store/authStore";

export default function DosenDashboard() {
  const { user } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  // Real Monitoring State
  const [monitoring, setMonitoring] = useState<DosenMonitoringResponse | null>(null);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>("");
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Filter & Search State
  const [statusFilter, setStatusFilter] = useState<
    "Semua" | "Tuntas" | "Sedang Belajar" | "Tertinggal"
  >("Semua");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Live Auto-Refresh State (15 Seconds Telemetry Interval)
  const [secondsUntilSync, setSecondsUntilSync] = useState<number>(15);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>("Baru saja");

  // Create Classroom Modal State
  const [isCreateClassOpen, setIsCreateClassOpen] = useState<boolean>(false);
  const [newClassName, setNewClassName] = useState<string>("");
  const [newClassDesc, setNewClassDesc] = useState<string>("");
  const [isSubmittingClass, setIsSubmittingClass] = useState<boolean>(false);
  const [classError, setClassError] = useState<string | null>(null);

  // Add Module to Classroom Modal State
  const [isAddModuleOpen, setIsAddModuleOpen] = useState<boolean>(false);
  const [selectedPresetSlug, setSelectedPresetSlug] = useState<string>(
    LEARNING_TOPICS[0]?.slug || "",
  );
  const [customModuleTitle, setCustomModuleTitle] = useState<string>("");
  const [customModuleKey, setCustomModuleKey] = useState<string>("");
  const [isSubmittingModule, setIsSubmittingModule] = useState<boolean>(false);

  // Upload Classroom File Material Modal State
  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState<boolean>(false);
  const [materialTitle, setMaterialTitle] = useState<string>("");
  const [materialFile, setMaterialFile] = useState<File | null>(null);
  const [isUploadingMaterial, setIsUploadingMaterial] = useState<boolean>(false);
  const [materialError, setMaterialError] = useState<string | null>(null);

  // Enrolled Students Roster Modal State
  const [isRosterModalOpen, setIsRosterModalOpen] = useState<boolean>(false);
  const [rosterSearch, setRosterSearch] = useState<string>("");

  // Classroom Assignments Modal State
  const [isAssignmentsModalOpen, setIsAssignmentsModalOpen] = useState<boolean>(false);

  // Log Modal State
  const [selectedStudent, setSelectedStudent] = useState<MonitoredStudentRow | null>(null);
  const [isLogModalOpen, setIsLogModalOpen] = useState<boolean>(false);
  const [studentStatuses, setStudentStatuses] = useState<
    Record<string, "Belum Ditangani" | "Dalam Penanganan" | "Selesai Ditinjau">
  >({});

  const fetchMonitoring = useCallback(
    async (classroomIdOverride?: string, silent = false) => {
      if (!silent) setIsRefreshing(true);
      try {
        const targetId = classroomIdOverride ?? selectedClassroomId;
        const query = targetId ? `?classroomId=${encodeURIComponent(targetId)}` : "";
        const res = await fetch(`/api/dosen/monitoring${query}`, { cache: "no-store" });
        if (res.ok) {
          const json = (await res.json()) as { success: boolean; data?: DosenMonitoringResponse };
          if (json.success && json.data) {
            setMonitoring(json.data);
            if (!targetId && json.data.selectedClassroomId) {
              setSelectedClassroomId(json.data.selectedClassroomId);
            }
            setLastSyncedTime(new Date().toLocaleTimeString("id-ID"));
          }
        }
      } catch {
        // silent fallback
      } finally {
        setIsLoadingData(false);
        setIsRefreshing(false);
      }
    },
    [selectedClassroomId],
  );

  useEffect(() => {
    setMounted(true);
    if (user?.role && user.role !== "dosen" && user.role !== "admin") {
      if (user.role === "mahasiswa") {
        router.push("/dashboard");
      }
    }
  }, [user, router]);

  useEffect(() => {
    fetchMonitoring(selectedClassroomId || undefined, false);
  }, [selectedClassroomId, fetchMonitoring]);

  // 15-second auto-refresh countdown (only when browser tab is visible)
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      setSecondsUntilSync((prev) => {
        if (prev <= 1) {
          fetchMonitoring(undefined, false);
          return 15;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [fetchMonitoring]);

  const handleManualRefresh = () => {
    setSecondsUntilSync(15);
    fetchMonitoring(undefined, false);
  };

  const activeUser = (mounted ? user : null) ?? {
    email: "dosen@nexed.ai",
    role: "dosen" as const,
    name: "Dosen Pengampu",
  };

  const classrooms: ClassroomSummary[] = monitoring?.classrooms || [];
  const activeClassroom: ClassroomSummary | null =
    classrooms.find((c) => c.id === (selectedClassroomId || monitoring?.selectedClassroomId)) ||
    classrooms[0] ||
    null;

  const students: MonitoredStudentRow[] = monitoring?.students || [];
  const stats = monitoring?.stats || {
    totalStudents: 0,
    averageScore: 0,
    atRiskCount: 0,
    completionRate: 0,
  };

  const atRiskStudents = useMemo(
    () => students.filter((s) => s.status === "Tertinggal"),
    [students],
  );

  const filteredStudents = useMemo(() => {
    return students.filter((item) => {
      const matchQuery =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.nim.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.currentStageTitle.toLowerCase().includes(searchQuery.toLowerCase());
      const matchStatus = statusFilter === "Semua" || item.status === statusFilter;
      return matchQuery && matchStatus;
    });
  }, [students, searchQuery, statusFilter]);

  const handleCopyClassCode = async () => {
    if (!activeClassroom?.code) return;
    try {
      await navigator.clipboard.writeText(activeClassroom.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    setIsSubmittingClass(true);
    setClassError(null);
    try {
      const res = await fetch("/api/dosen/classrooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newClassName.trim(),
          description: newClassDesc.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: ClassroomSummary;
        message?: string;
      };
      if (res.ok && json.success && json.data) {
        setNewClassName("");
        setNewClassDesc("");
        setIsCreateClassOpen(false);
        setSelectedClassroomId(json.data.id);
        await fetchMonitoring(json.data.id, false);
      } else {
        setClassError(json.message || "Gagal membuat kelas.");
      }
    } catch {
      setClassError("Terjadi kesalahan jaringan.");
    } finally {
      setIsSubmittingClass(false);
    }
  };

  const handleAddModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassroom) return;
    const preset = LEARNING_TOPICS.find((t) => t.slug === selectedPresetSlug);
    const moduleKey = (customModuleKey.trim() || preset?.slug || "").toLowerCase();
    const moduleTitle = customModuleTitle.trim() || preset?.title || "";
    if (!moduleKey || !moduleTitle) return;

    setIsSubmittingModule(true);
    try {
      const res = await fetch("/api/dosen/classrooms/modules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classroomId: activeClassroom.id,
          moduleKey,
          moduleTitle,
        }),
      });
      if (res.ok) {
        setCustomModuleKey("");
        setCustomModuleTitle("");
        setIsAddModuleOpen(false);
        await fetchMonitoring(activeClassroom.id, false);
      }
    } finally {
      setIsSubmittingModule(false);
    }
  };

  const handleRemoveModule = async (moduleKey: string) => {
    if (!activeClassroom) return;
    await fetch(
      `/api/dosen/classrooms/modules?classroomId=${encodeURIComponent(activeClassroom.id)}&moduleKey=${encodeURIComponent(moduleKey)}`,
      { method: "DELETE" },
    );
    await fetchMonitoring(activeClassroom.id, false);
  };

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassroom || !materialFile) return;
    setIsUploadingMaterial(true);
    setMaterialError(null);
    try {
      const formData = new FormData();
      formData.append("classroomId", activeClassroom.id);
      if (materialTitle.trim()) {
        formData.append("title", materialTitle.trim());
      }
      formData.append("file", materialFile);

      const res = await fetch("/api/dosen/classrooms/materials", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { success: boolean; message?: string };
      if (res.ok && json.success) {
        setMaterialTitle("");
        setMaterialFile(null);
        await fetchMonitoring(activeClassroom.id, false);
      } else {
        setMaterialError(json.message || "Gagal mengunggah file materi.");
      }
    } catch {
      setMaterialError("Terjadi kesalahan jaringan saat mengunggah file.");
    } finally {
      setIsUploadingMaterial(false);
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    if (!activeClassroom) return;
    await fetch(
      `/api/dosen/classrooms/materials?classroomId=${encodeURIComponent(activeClassroom.id)}&materialId=${encodeURIComponent(materialId)}`,
      { method: "DELETE" },
    );
    await fetchMonitoring(activeClassroom.id, false);
  };

  const handleOpenLog = (student: MonitoredStudentRow) => {
    setSelectedStudent(student);
    setIsLogModalOpen(true);
  };

  const handleCloseLog = () => {
    setIsLogModalOpen(false);
  };

  const handleStatusChange = (
    studentName: string,
    newStatus: "Belum Ditangani" | "Dalam Penanganan" | "Selesai Ditinjau",
  ) => {
    setStudentStatuses((prev) => ({
      ...prev,
      [studentName]: newStatus,
    }));
  };

  const handleExportCSV = () => {
    const headers = [
      "Nama Mahasiswa",
      "NIM",
      "Kelas",
      "Simpul Mindmap",
      "Progres (%)",
      "Status",
      "Skor Kuis",
      "Aktivitas Terakhir",
    ];
    const rows = students.map((s) => [
      `"${s.name}"`,
      `"${s.nim}"`,
      `"${s.classroomName}"`,
      `"${s.currentStageTitle}"`,
      s.progressPercent,
      `"${s.status}"`,
      s.lastQuizScore,
      `"${s.lastActive}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Laporan_Analitik_Mahasiswa_NEXED_AI_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="bg-[#FAFAFA] dark:bg-[#09090B] text-black dark:text-white min-h-screen flex flex-col font-['Inter',sans-serif] antialiased transition-colors duration-200">
      {/* Top Header Navbar - Minimal NexedAI Bento */}
      <header className="bg-white/90 dark:bg-[#0B0B0D]/90 backdrop-blur-md border-b border-black/8 dark:border-white/10 sticky top-0 z-20 px-6 py-4 transition-colors">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-[11px] font-mono font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              <span>Portal Pengajar &amp; Pembimbing</span>
              <span className="text-neutral-300 dark:text-neutral-700">/</span>
              <span className="text-black dark:text-neutral-200">
                {activeClassroom ? activeClassroom.name : "Belum Ada Kelas"}
              </span>
            </div>
            <h1
              suppressHydrationWarning
              className="text-xl sm:text-2xl font-light text-black dark:text-white tracking-tight flex items-center gap-2.5"
            >
              <span>
                Live Report Analitik:{" "}
                <span className="font-medium">
                  {activeUser.name || activeUser.email.split("@")[0]}
                </span>
              </span>
            </h1>
          </div>

          <div className="flex items-center space-x-2.5 flex-wrap">
            {/* Live Monitoring Badge */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 font-mono text-xs font-medium shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>LIVE MONITORING</span>
              <span className="text-neutral-500 dark:text-neutral-400 font-normal">
                ({secondsUntilSync}s)
              </span>
            </div>

            <ThemeToggle compact />

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="p-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-neutral-200 transition-colors border border-black/10 dark:border-white/10 cursor-pointer"
              title="Segarkan data seketika"
              aria-label="Segarkan data seketika"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshing ? "animate-spin text-indigo-600 dark:text-indigo-400" : ""}`}
              />
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={students.length === 0}
              className="px-4 py-2 rounded-full bg-black dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-40 text-white dark:text-black font-medium text-xs transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor Laporan CSV</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-6 py-8 space-y-6 w-full">
        {/* Classroom Control Bar: Switcher, Class Code, Create Class, Assign Module */}
        <section className="p-5 bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 rounded-3xl shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Kelas Aktif:
              </span>
              {classrooms.length > 0 ? (
                <select
                  aria-label="Pilih kelas yang dipantau"
                  value={activeClassroom?.id || ""}
                  onChange={(e) => setSelectedClassroomId(e.target.value)}
                  className="px-3.5 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs font-medium text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white cursor-pointer"
                >
                  {classrooms.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.studentCount} Mhs • {cls.moduleCount} Modul)
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs text-neutral-500 dark:text-neutral-400 italic">
                  Belum ada kelas dibuat
                </span>
              )}
            </div>

            {activeClassroom && (
              <button
                type="button"
                onClick={handleCopyClassCode}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/15 text-xs font-mono font-semibold text-black dark:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                title="Salin kode kelas untuk dibagikan ke mahasiswa"
              >
                <span className="text-neutral-500 dark:text-neutral-400 font-normal">Kode:</span>
                <span>{activeClassroom.code}</span>
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-neutral-500" />
                )}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeClassroom && (
              <>
                <button
                  type="button"
                  onClick={() => setIsRosterModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white border border-black/10 dark:border-white/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Daftar Mahasiswa ({students.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAssignmentsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white border border-black/10 dark:border-white/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Penugasan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsMaterialModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white border border-black/10 dark:border-white/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Upload Materi File ({activeClassroom.materials?.length || 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddModuleOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white border border-black/10 dark:border-white/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Kelola Modul Kelas ({activeClassroom.moduleCount})</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsCreateClassOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-medium transition-colors cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Kelas Baru</span>
            </button>
          </div>
        </section>

        {/* Empty Classroom Onboarding Banner */}
        {!isLoadingData && classrooms.length === 0 && (
          <div className="p-8 bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 rounded-3xl text-center space-y-3">
            <h2 className="text-lg font-medium text-black dark:text-white">
              Mulai Pantau Mahasiswa dengan Kode Kelas
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-xl mx-auto leading-relaxed">
              Buat kelas terlebih dahulu untuk mendapatkan <strong>Kode Kelas</strong> unik dan
              menautkan modul pembelajaran resmi. Hanya mahasiswa yang bergabung ke kelas Anda yang
              akan dipantau progresnya—materi belajar pribadi mahasiswa tetap privat.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsCreateClassOpen(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-medium cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Kelas Pertama</span>
              </button>
            </div>
          </div>
        )}

        {/* Quick Metric Cards - Minimal Bento Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-6 bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 rounded-3xl shadow-xs hover:border-black/20 dark:hover:border-white/20 transition-all duration-300">
            <div className="flex justify-between items-center mb-2">
              <span className="text-neutral-500 dark:text-neutral-400 font-mono text-[11px] uppercase tracking-wider">
                Total Mahasiswa
              </span>
              <Users className="w-4 h-4 text-neutral-600 dark:text-neutral-300" />
            </div>
            <div className="text-3xl font-light text-black dark:text-white tracking-tight font-mono">
              {stats.totalStudents} Siswa
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
              <span>Terdaftar di kelas aktif</span>
            </p>
          </div>

          <div className="p-6 bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 rounded-3xl shadow-xs hover:border-black/20 dark:hover:border-white/20 transition-all duration-300">
            <div className="flex justify-between items-center mb-2">
              <span className="text-neutral-500 dark:text-neutral-400 font-mono text-[11px] uppercase tracking-wider">
                Rata-rata Skor Kelas
              </span>
              <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-3xl font-light text-black dark:text-white tracking-tight font-mono">
              {stats.averageScore}%
            </div>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1.5 font-medium">
              Target Penguasaan: &gt;70%
            </p>
          </div>

          <div className="p-6 bg-white dark:bg-[#111113] border border-rose-500/25 dark:border-rose-500/30 rounded-3xl shadow-xs hover:border-rose-500/50 transition-all duration-300 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/5 dark:bg-rose-500/10 rounded-full blur-2xl pointer-events-none" />
            <div className="flex justify-between items-center mb-2">
              <span className="text-rose-600 dark:text-rose-400 font-mono text-[11px] uppercase tracking-wider">
                Perlu Intervensi Remedial
              </span>
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </div>
            <div className="text-3xl font-light text-rose-600 dark:text-rose-400 tracking-tight font-mono">
              {stats.atRiskCount} Mahasiswa
            </div>
            <p className="text-xs text-rose-600/80 dark:text-rose-300/80 mt-1.5 font-medium">
              Peringatan Dini Sistem (At-Risk)
            </p>
          </div>

          <div className="p-6 bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 rounded-3xl shadow-xs hover:border-black/20 dark:hover:border-white/20 transition-all duration-300">
            <div className="flex justify-between items-center mb-2">
              <span className="text-neutral-500 dark:text-neutral-400 font-mono text-[11px] uppercase tracking-wider">
                Tingkat Ketuntasan
              </span>
              <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="text-3xl font-light text-black dark:text-white tracking-tight font-mono">
              {stats.completionRate}%
            </div>
            <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1.5 font-medium">
              {stats.completionRate >= 75 ? "Kategori: Sangat Baik" : "Pantau Progres Kelas"}
            </p>
          </div>
        </div>

        {/* Section 1: Alert Mahasiswa Berisiko (Early Warning) */}
        <section id="alerts" aria-labelledby="alert-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="alert-heading"
              className="text-lg sm:text-xl font-medium text-black dark:text-white flex items-center gap-2 tracking-tight"
            >
              <AlertTriangle className="w-5 h-5 text-amber-500 dark:text-amber-400 shrink-0" />
              <span>Peringatan Dini Mahasiswa Berisiko (Early Warning Telemetry)</span>
            </h2>
            <span className="text-[11px] font-mono text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/25 px-3 py-1 rounded-full uppercase tracking-wider">
              {atRiskStudents.length} Peringatan Aktif
            </span>
          </div>

          {atRiskStudents.length === 0 ? (
            <div className="p-6 bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 rounded-3xl text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                {students.length === 0
                  ? "Belum ada mahasiswa yang terdeteksi berisiko di kelas ini."
                  : "Semua mahasiswa di kelas ini berada dalam jalur belajar yang aman."}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {atRiskStudents.map((student) => {
                const currentStatus = studentStatuses[student.name] || student.interventionStatus;
                return (
                  <div
                    key={student.id}
                    className="p-6 bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 hover:border-rose-500/40 rounded-3xl shadow-xs transition-all"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h3 className="font-semibold text-base text-black dark:text-white">
                          {student.name}
                        </h3>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                          NIM: {student.nim}
                        </span>
                      </div>
                      {currentStatus === "Selesai Ditinjau" ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          Selesai Ditinjau
                        </span>
                      ) : currentStatus === "Dalam Penanganan" ? (
                        <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 px-2.5 py-0.5 rounded-full">
                          Dalam Bimbingan
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 rounded-full">
                          {student.riskLevel === "Tinggi" ? "Risiko Tinggi" : "Perlu Atensi"}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 mb-4 leading-relaxed">
                      {student.riskReason || "Membutuhkan perhatian pada modul kelas."}
                    </p>
                    <div className="flex items-center justify-between pt-3 border-t border-black/6 dark:border-white/10 text-xs gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400 font-medium">
                        Rekomendasi: {student.recommendedAction}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenLog(student)}
                        className="font-semibold text-black dark:text-white hover:bg-[#F4F4F6] dark:hover:bg-neutral-800 flex items-center gap-1 cursor-pointer transition-colors px-3 py-1.5 rounded-full border border-black/10 dark:border-white/10 shrink-0"
                      >
                        <span>Tinjau Log</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: LIVE REPORT TABEL PROGRES MAHASISWA PER SIMPUL MINDMAP */}
        <section id="distribusi" aria-labelledby="live-table-heading" className="space-y-4">
          <div className="p-6 bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 rounded-3xl shadow-xs space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="inline-block text-[11px] font-mono font-medium text-black dark:text-neutral-200 bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 px-3 py-1 rounded-full uppercase tracking-wider mb-2">
                  Real-Time Telemetry Table (Khusus Modul Kelas)
                </span>
                <h2
                  id="live-table-heading"
                  className="text-xl sm:text-2xl font-light text-black dark:text-white tracking-tight"
                >
                  Tabel Progres Mahasiswa per Modul Kelas
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Menampilkan progres dan skor kuis mahasiswa khusus pada modul yang ditautkan ke
                  kelas ini.
                </p>
              </div>

              <div className="text-xs font-mono text-neutral-500 dark:text-neutral-400 bg-[#F4F4F6] dark:bg-neutral-900 px-3.5 py-1.5 rounded-full border border-black/8 dark:border-white/10 self-start md:self-auto">
                Sinkronisasi Terakhir:{" "}
                <strong className="text-black dark:text-white">{lastSyncedTime}</strong>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-black/6 dark:border-white/10">
              {/* Filter Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                {(["Semua", "Tuntas", "Sedang Belajar", "Tertinggal"] as const).map((tab) => {
                  const count = students.filter((s) => tab === "Semua" || s.status === tab).length;
                  const isActiveTab = statusFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                        isActiveTab
                          ? "bg-black dark:bg-white text-white dark:text-black border-black dark:border-white shadow-xs"
                          : "bg-[#F4F4F6] dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-black/8 dark:border-white/10 hover:text-black dark:hover:text-white hover:border-black/20 dark:hover:border-white/20"
                      }`}
                    >
                      <span>{tab}</span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                          isActiveTab
                            ? "bg-white/20 dark:bg-black/15 text-white dark:text-black"
                            : "bg-black/8 dark:bg-white/10 text-neutral-700 dark:text-neutral-300"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search Box */}
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, NIM, atau modul..."
                  className="w-full pl-10 pr-4 py-2 bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 rounded-full text-xs text-black dark:text-white placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white transition-all"
                />
              </div>
            </div>

            {/* Live Data Table */}
            <div className="overflow-x-auto rounded-2xl border border-black/8 dark:border-white/10">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F4F4F6] dark:bg-neutral-900/90 text-neutral-600 dark:text-neutral-400 uppercase font-mono text-[10px] tracking-wider border-b border-black/8 dark:border-white/10">
                    <th className="py-3.5 px-4 font-semibold">Mahasiswa</th>
                    <th className="py-3.5 px-4 font-semibold">Modul &amp; Tahap Saat Ini</th>
                    <th className="py-3.5 px-4 font-semibold">Progres Modul</th>
                    <th className="py-3.5 px-4 font-semibold">Skor Kuis</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 font-semibold">Aktivitas Terakhir</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/6 dark:divide-white/10">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-neutral-500 dark:text-neutral-400"
                      >
                        {students.length === 0 && activeClassroom
                          ? `Belum ada mahasiswa bergabung di kelas ini. Bagikan kode kelas "${activeClassroom.code}" ke mahasiswa Anda.`
                          : "Tidak ada mahasiswa yang sesuai dengan filter pencarian."}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student) => (
                      <tr
                        key={student.id}
                        className="hover:bg-[#FAFAFA] dark:hover:bg-neutral-900/60 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-black dark:text-white text-xs">
                            {student.name}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                            NIM: {student.nim}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-[#F4F4F6] dark:bg-neutral-800 text-black dark:text-white border border-black/10 dark:border-white/10 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                              {student.currentStageNumber}
                            </span>
                            <span className="font-medium text-neutral-800 dark:text-neutral-200 line-clamp-1">
                              {student.currentStageTitle}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="space-y-1 w-32">
                            <div className="flex justify-between text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                              <span>{student.progressPercent}%</span>
                              <span>Tahap {student.currentStageNumber}/4</span>
                            </div>
                            <div className="w-full bg-neutral-200 dark:bg-neutral-800 h-1.5 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  student.progressPercent === 100
                                    ? "bg-emerald-500"
                                    : student.progressPercent < 40
                                      ? "bg-rose-500"
                                      : "bg-black dark:bg-white"
                                }`}
                                style={{ width: `${student.progressPercent}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`font-mono font-semibold text-xs px-2.5 py-0.5 rounded-full border ${
                              student.lastQuizScore >= 85
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                : student.lastQuizScore >= 60
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                  : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                            }`}
                          >
                            {student.lastQuizScore}/100
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          {student.status === "Tuntas" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Tuntas</span>
                            </span>
                          ) : student.status === "Sedang Belajar" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F4F4F6] dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-black/10 dark:border-white/15">
                              <Zap className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                              <span>Sedang Belajar</span>
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Tertinggal (At-Risk)</span>
                              </span>
                              {student.riskReason && (
                                <p className="text-[10px] text-rose-600 dark:text-rose-400">
                                  {student.riskReason}
                                </p>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3 h-3 text-neutral-400" />
                            <span>{student.lastActive}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenLog(student)}
                            className="px-3.5 py-1.5 bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-black dark:text-white rounded-full text-xs font-medium border border-black/10 dark:border-white/10 transition-colors cursor-pointer"
                          >
                            Tinjau Log
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      {/* Modal Buat Kelas Baru */}
      {isCreateClassOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#111113] border border-black/10 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-black dark:text-white">
                Buat Kelas / Mata Kuliah Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateClassOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateClassroom} className="space-y-4">
              <div>
                <label
                  htmlFor="new-class-name"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Nama Kelas &amp; Mata Kuliah
                </label>
                <input
                  id="new-class-name"
                  type="text"
                  required
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="Contoh: Algoritma & Pemrograman (TI-2A)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
              <div>
                <label
                  htmlFor="new-class-desc"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Deskripsi Singkat (Opsional)
                </label>
                <textarea
                  id="new-class-desc"
                  rows={2}
                  value={newClassDesc}
                  onChange={(e) => setNewClassDesc(e.target.value)}
                  placeholder="Keterangan semester atau jadwal praktikum..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
              {classError && <p className="text-xs text-rose-500">{classError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateClassOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-medium bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingClass}
                  className="px-5 py-2 rounded-full text-xs font-medium bg-black dark:bg-white text-white dark:text-black cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingClass ? "Membuat..." : "Buat & Generate Kode"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Kelola Modul Kelas */}
      {isAddModuleOpen && activeClassroom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#111113] border border-black/10 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-lg p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-black dark:text-white">
                  Kelola Modul Resmi Kelas
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Hanya progres pada modul di bawah ini yang dipantau di dashboard dosen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModuleOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Daftar Modul Kelas Saat Ini */}
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {activeClassroom.modules.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 italic py-2">
                  Belum ada modul ditautkan ke kelas ini.
                </p>
              ) : (
                activeClassroom.modules.map((mod) => (
                  <div
                    key={mod.id}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/8 dark:border-white/10 text-xs"
                  >
                    <div>
                      <div className="font-medium text-black dark:text-white">
                        {mod.moduleTitle}
                      </div>
                      <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                        key: {mod.moduleKey}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveModule(mod.moduleKey)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      title="Hapus modul dari kelas"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Form Tambah Modul */}
            <form
              onSubmit={handleAddModule}
              className="space-y-3 pt-3 border-t border-black/8 dark:border-white/10"
            >
              <div>
                <label
                  htmlFor="preset-module-select"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Pilih dari Silabus Modul NexedAI
                </label>
                <select
                  id="preset-module-select"
                  value={selectedPresetSlug}
                  onChange={(e) => setSelectedPresetSlug(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white"
                >
                  {LEARNING_TOPICS.map((topic) => (
                    <option key={topic.slug} value={topic.slug}>
                      {topic.meeting}: {topic.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={customModuleTitle}
                  onChange={(e) => setCustomModuleTitle(e.target.value)}
                  placeholder="Atau judul modul kustom..."
                  className="px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white"
                />
                <input
                  type="text"
                  value={customModuleKey}
                  onChange={(e) => setCustomModuleKey(e.target.value)}
                  placeholder="Key modul kustom (slug)..."
                  className="px-3 py-2 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModuleOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-medium bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-white cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingModule}
                  className="px-5 py-2 rounded-full text-xs font-medium bg-black dark:bg-white text-white dark:text-black cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingModule ? "Menambahkan..." : "Tambahkan ke Kelas"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Upload & Kelola Materi File Kelas */}
      {isMaterialModalOpen && activeClassroom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#111113] border border-black/10 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-lg p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-black dark:text-white">
                  Materi File Kelas ({activeClassroom.name})
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Unggah PDF, DOCX, PPTX, XLSX, TXT, gambar, atau ZIP (maks 4 MB di Vercel / 10 MB
                  lokal) agar langsung bisa dibuka mahasiswa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMaterialModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Daftar Materi Terunggah */}
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {!activeClassroom.materials || activeClassroom.materials.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 italic py-2">
                  Belum ada file materi yang diunggah ke kelas ini.
                </p>
              ) : (
                activeClassroom.materials.map((mat) => (
                  <div
                    key={mat.id}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/8 dark:border-white/10 text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-black dark:text-white truncate">
                        {mat.title}
                      </div>
                      <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                        {mat.fileName} • {(mat.fileSize / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={`/api/materials/${mat.id}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-[11px] font-medium text-black dark:text-white hover:opacity-80"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Buka</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteMaterial(mat.id)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title="Hapus file materi"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Form Upload File Baru */}
            <form
              onSubmit={handleUploadMaterial}
              className="space-y-3 pt-3 border-t border-black/8 dark:border-white/10"
            >
              <div>
                <label
                  htmlFor="material-title-input"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Judul Materi (Opsional)
                </label>
                <input
                  id="material-title-input"
                  type="text"
                  value={materialTitle}
                  onChange={(e) => setMaterialTitle(e.target.value)}
                  placeholder="Contoh: Slide Pertemuan 1 - Algoritma"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="material-file-input"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Pilih File Materi (PDF, DOCX, PPTX, TXT, dll.)
                </label>
                <input
                  id="material-file-input"
                  type="file"
                  required
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.csv,.zip,image/*"
                  onChange={(e) => setMaterialFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-neutral-600 dark:text-neutral-300 file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-medium file:bg-black file:text-white dark:file:bg-white dark:file:text-black cursor-pointer"
                />
              </div>

              {materialError && <p className="text-xs text-rose-500">{materialError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsMaterialModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-medium bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-white cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={isUploadingMaterial || !materialFile}
                  className="px-5 py-2 rounded-full text-xs font-medium bg-black dark:bg-white text-white dark:text-black cursor-pointer disabled:opacity-50"
                >
                  {isUploadingMaterial ? "Mengunggah..." : "Unggah ke Kelas"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Daftar Mahasiswa yang Masuk di Kelas */}
      {isRosterModalOpen && activeClassroom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#111113] border border-black/10 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-black dark:text-white">
                  Daftar Mahasiswa di {activeClassroom.name}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Total {students.length} mahasiswa terdaftar • Kode kelas:{" "}
                  <span className="font-mono font-semibold text-black dark:text-white">
                    {activeClassroom.code}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRosterModalOpen(false)}
                aria-label="Tutup daftar mahasiswa"
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {students.length > 0 && (
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Cari nama, NIM, atau email mahasiswa..."
                  className="w-full pl-10 pr-4 py-2 bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 rounded-full text-xs text-black dark:text-white placeholder:text-neutral-500 focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
            )}

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {students.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-black/15 dark:border-white/15 text-center space-y-3">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Belum ada mahasiswa yang bergabung ke kelas ini. Bagikan kode kelas berikut ke
                    mahasiswa Anda:
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyClassCode}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/15 text-xs font-mono font-semibold text-black dark:text-white cursor-pointer"
                  >
                    <span>{activeClassroom.code}</span>
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-neutral-500" />
                    )}
                  </button>
                </div>
              ) : (
                students
                  .filter((s) => {
                    const q = rosterSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      s.name.toLowerCase().includes(q) ||
                      s.nim.toLowerCase().includes(q) ||
                      s.email.toLowerCase().includes(q)
                    );
                  })
                  .map((student) => (
                    <div
                      key={student.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#FAFAFA] dark:bg-neutral-900 border border-black/8 dark:border-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-black dark:bg-white text-white dark:text-black flex items-center justify-center text-xs font-mono font-semibold shrink-0">
                          {student.name
                            .split(" ")
                            .filter(Boolean)
                            .map((n) => n[0]?.toUpperCase())
                            .slice(0, 2)
                            .join("")}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-black dark:text-white truncate">
                            {student.name}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                            NIM: {student.nim} • {student.email}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${
                            student.status === "Tuntas"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                              : student.status === "Tertinggal"
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                : "bg-[#F4F4F6] dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-black/10 dark:border-white/15"
                          }`}
                        >
                          {student.progressPercent}% • {student.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setIsRosterModalOpen(false);
                            handleOpenLog(student);
                          }}
                          className="px-3 py-1 rounded-full bg-white dark:bg-neutral-800 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black border border-black/10 dark:border-white/10 text-[11px] font-medium text-black dark:text-white transition-colors cursor-pointer"
                        >
                          Tinjau Log
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-black/8 dark:border-white/10">
              <button
                type="button"
                onClick={() => setIsRosterModalOpen(false)}
                className="px-4 py-2 rounded-full text-xs font-medium bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Penugasan Kelas */}
      {activeClassroom && (
        <ClassroomAssignmentsModal
          isOpen={isAssignmentsModalOpen}
          classroomId={activeClassroom.id}
          classroomName={activeClassroom.name}
          totalStudents={students.length}
          onClose={() => setIsAssignmentsModalOpen(false)}
        />
      )}

      {/* Modal Tinjau Log Aktivitas & Intervensi Dosen */}
      <NexedStudentLogModal
        isOpen={isLogModalOpen}
        studentName={selectedStudent?.name || null}
        studentId={selectedStudent?.id || null}
        classroomId={activeClassroom?.id || null}
        lecturerName={activeUser.name}
        realStudentDetail={selectedStudent?.detail || null}
        onClose={handleCloseLog}
        onStatusChange={handleStatusChange}
        onInterventionSent={() => fetchMonitoring(activeClassroom?.id, true)}
      />
    </div>
  );
}
