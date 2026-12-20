"use client";

import { CheckCircle2, ClipboardList, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ClassroomAssignmentItem } from "../lib/server/monitoringDb";

interface StudentAssignmentsSectionProps {
  classroomId: string;
}

export default function StudentAssignmentsSection({ classroomId }: StudentAssignmentsSectionProps) {
  const [assignments, setAssignments] = useState<ClassroomAssignmentItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [openFormId, setOpenFormId] = useState<string | null>(null);

  const loadAssignments = useCallback(async () => {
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
    } catch {
      // silent
    }
  }, [classroomId]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  if (assignments.length === 0) return null;

  const handleSubmit = async (assignmentId: string) => {
    const content = (drafts[assignmentId] || "").trim();
    if (!content) return;
    setSubmittingId(assignmentId);
    try {
      const res = await fetch("/api/classrooms/assignments/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId, content }),
      });
      if (res.ok) {
        setOpenFormId(null);
        await loadAssignments();
      }
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="pt-2 border-t border-black/6 dark:border-white/10 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
        <ClipboardList className="w-3.5 h-3.5" />
        <span>Penugasan dari Dosen ({assignments.length})</span>
      </div>

      <div className="space-y-2">
        {assignments.map((item) => {
          const mySub = item.mySubmission;
          const isOpen = openFormId === item.id;
          return (
            <div
              key={item.id}
              className="p-3 rounded-xl bg-white dark:bg-neutral-800/80 border border-black/8 dark:border-white/10 space-y-2"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-black dark:text-white">
                    {item.title}
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {item.description}
                  </p>
                  {item.dueDate && (
                    <span className="text-[10px] font-mono text-neutral-400">
                      Deadline:{" "}
                      {new Date(item.dueDate).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {mySub ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                      <CheckCircle2 className="w-3 h-3" />
                      {mySub.status}
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-mono">
                      Belum Dikerjakan
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isOpen && mySub && !drafts[item.id]) {
                        setDrafts((prev) => ({ ...prev, [item.id]: mySub.content }));
                      }
                      setOpenFormId(isOpen ? null : item.id);
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-[11px] font-medium text-black dark:text-white cursor-pointer"
                  >
                    {isOpen ? "Batal" : mySub ? "Ubah Jawaban" : "Kerjakan"}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="pt-2 space-y-2 border-t border-black/6 dark:border-white/10">
                  <textarea
                    rows={2}
                    value={drafts[item.id] || ""}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    placeholder="Tulis jawaban atau tempel tautan tugas (Google Drive / GitHub)..."
                    className="w-full px-3 py-2 rounded-xl bg-[#FAFAFA] dark:bg-neutral-950 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={submittingId === item.id}
                      onClick={() => handleSubmit(item.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-black dark:bg-white text-white dark:text-black text-[11px] font-medium cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" />
                      <span>{submittingId === item.id ? "Mengirim..." : "Kumpulkan Tugas"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
