"use client";

import { Calendar, CheckCircle2, ClipboardList, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ClassroomAssignmentItem } from "../lib/server/monitoringDb";

interface ClassroomAssignmentsModalProps {
  isOpen: boolean;
  classroomId: string;
  classroomName: string;
  totalStudents: number;
  onClose: () => void;
}

export default function ClassroomAssignmentsModal({
  isOpen,
  classroomId,
  classroomName,
  totalStudents,
  onClose,
}: ClassroomAssignmentsModalProps) {
  const [assignments, setAssignments] = useState<ClassroomAssignmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadAssignments = useCallback(async () => {
    if (!classroomId) return;
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/classrooms/assignments?classroomId=${encodeURIComponent(classroomId)}`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          success: boolean;
          data?: ClassroomAssignmentItem[];
        };
        if (json.success && Array.isArray(json.data)) {
          setAssignments(json.data);
        }
      }
    } finally {
      setIsLoading(false);
    }
  }, [classroomId]);

  useEffect(() => {
    if (isOpen && classroomId) {
      loadAssignments();
    }
  }, [isOpen, classroomId, loadAssignments]);

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/classrooms/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classroomId,
          title: title.trim(),
          description: description.trim(),
          dueDate: dueDate || null,
        }),
      });
      const json = (await res.json()) as { success: boolean; message?: string };
      if (res.ok && json.success) {
        setTitle("");
        setDescription("");
        setDueDate("");
        await loadAssignments();
      } else {
        setError(json.message || "Gagal membuat tugas.");
      }
    } catch {
      setError("Terjadi kesalahan jaringan.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (assignmentId: string) => {
    await fetch(`/api/classrooms/assignments?assignmentId=${encodeURIComponent(assignmentId)}`, {
      method: "DELETE",
    });
    await loadAssignments();
  };

  const handleReviewStatus = async (submissionId: string, status: "Dinilai" | "Perlu Revisi") => {
    await fetch("/api/classrooms/assignments/submit", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submissionId, status }),
    });
    await loadAssignments();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#111113] border border-black/10 dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-5 h-5 text-black dark:text-white shrink-0" />
            <div>
              <h3 className="text-base font-semibold text-black dark:text-white">
                Penugasan Kelas ({classroomName})
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Buat tugas untuk mahasiswa dan pantau pengumpulannya.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal penugasan"
            className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto space-y-5 pr-1 flex-1">
          {/* Form Buat Tugas Baru */}
          <form
            onSubmit={handleCreate}
            className="p-4 rounded-2xl bg-[#FAFAFA] dark:bg-neutral-900 border border-black/8 dark:border-white/10 space-y-3"
          >
            <div className="text-xs font-semibold text-black dark:text-white">
              Buat Penugasan Baru
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul tugas (mis. Latihan Tracing Loop)"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-950 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white"
            />
            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Instruksi pengerjaan tugas..."
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-950 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-950 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? "Menyimpan..." : "Bagikan Tugas"}
              </button>
            </div>
            {error && <p className="text-xs text-rose-500">{error}</p>}
          </form>

          {/* Daftar Tugas Aktif */}
          <div className="space-y-3">
            {isLoading ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 text-center py-4">
                Memuat daftar tugas...
              </p>
            ) : assignments.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 text-center py-4 italic">
                Belum ada penugasan di kelas ini.
              </p>
            ) : (
              assignments.map((item) => {
                const isExpanded = expandedId === item.id;
                const subs = item.submissions || [];
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-black/8 dark:border-white/10 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-semibold text-black dark:text-white">
                          {item.title}
                        </h4>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                          {item.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                          {item.dueDate && (
                            <span>
                              Deadline:{" "}
                              {new Date(item.dueDate).toLocaleDateString("id-ID", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-[#F4F4F6] dark:bg-neutral-800 text-black dark:text-white">
                            {item.submissionCount}/{totalStudents} Mengumpulkan
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="px-2.5 py-1 rounded-full bg-[#F4F4F6] dark:bg-neutral-800 text-[11px] font-medium text-black dark:text-white cursor-pointer"
                        >
                          {isExpanded ? "Tutup" : "Lihat Pengumpulan"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          title="Hapus tugas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-2.5 border-t border-black/6 dark:border-white/10 space-y-2">
                        {subs.length === 0 ? (
                          <p className="text-[11px] text-neutral-500 italic">
                            Belum ada mahasiswa yang mengumpulkan tugas ini.
                          </p>
                        ) : (
                          subs.map((sub) => (
                            <div
                              key={sub.id}
                              className="p-3 rounded-xl bg-[#FAFAFA] dark:bg-neutral-950 border border-black/6 dark:border-white/10 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-black dark:text-white">
                                  {sub.studentName} ({sub.studentNim})
                                </span>
                                <span className="font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px]">
                                  {sub.status}
                                </span>
                              </div>
                              <p className="text-xs text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                                {sub.content}
                              </p>
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleReviewStatus(sub.id, "Dinilai")}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-medium cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Tandai Dinilai</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReviewStatus(sub.id, "Perlu Revisi")}
                                  className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-medium cursor-pointer"
                                >
                                  Perlu Revisi
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
