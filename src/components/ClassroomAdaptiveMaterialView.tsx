"use client";

import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Send,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import ThemeToggle from "./ThemeToggle";

interface LearningStage {
  id?: number;
  title?: string;
  description?: string;
  summary?: string;
  actionItems?: string[];
}

interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

interface SummaryObject {
  overview?: string;
  industryContext?: string;
  keyTakeaways?: string[];
  keyPoints?: string[];
  technicalProcedures?: string[];
  commonPitfalls?: string[];
  proTips?: string[];
}

interface AdaptiveMaterialPayload {
  materialId: string;
  classroomId: string;
  moduleKey: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  contentSample: string;
  analysis: {
    title?: string;
    summary?: string | SummaryObject;
    overview?: string;
    keyConcepts?: Array<string | { title?: string; name?: string; explanation?: string }>;
    learningStages?: LearningStage[];
    stages?: LearningStage[];
    quiz?: QuizQuestionItem[];
    quizzes?: QuizQuestionItem[];
  };
}

function toSafeText(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.overview === "string") return obj.overview;
    if (typeof obj.text === "string") return obj.text;
    if (typeof obj.description === "string") return obj.description;
    if (typeof obj.title === "string") return obj.title;
  }
  return fallback;
}

function cleanInstitutionalNoise(text: string): string {
  return text
    .replace(/\[\s*[xX ]?\s*\]/g, " ")
    .replace(
      /\b(UNS\s*Madiun|Universitas\s+Sebelas\s+Maret|Sekolah\s+Vokasi\s*UNS|SV\s*UNS|PSDKU\s*(UNS|Madiun)?|Kampus\s+Madiun)\b/gi,
      " ",
    )
    .replace(/[•·]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    const key = `${idx}-${part.slice(0, 12)}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-black dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={key}>{part}</span>;
  });
}

function FormattedAiMessage({ text }: { text: string }) {
  // Break inline headings / bullets returned by LLM into clean lines
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/\s*(#{1,4}\s+)/g, "\n\n$1")
    .replace(/\s+(\*\s+\*\*)/g, "\n* **")
    .replace(/\s+(-\s+\*\*)/g, "\n- **")
    .replace(/\s+(\d+\.\s+\*\*)/g, "\n$1")
    .trim();

  const lines = normalized.split("\n");

  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={`sp-${idx}`} className="h-1" />;

        const headingMatch = line.match(/^#{1,4}\s+(.+)/);
        if (headingMatch?.[1]) {
          return (
            <h4 key={`hd-${idx}`} className="font-semibold text-xs text-black dark:text-white pt-1">
              {renderInlineMarkdown(headingMatch[1])}
            </h4>
          );
        }

        const bulletMatch = line.match(/^[-*•]\s+(.+)/);
        if (bulletMatch?.[1]) {
          return (
            <div key={`bl-${idx}`} className="flex items-start gap-2 pl-1">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
              <div className="flex-1 min-w-0">{renderInlineMarkdown(bulletMatch[1])}</div>
            </div>
          );
        }

        const numMatch = line.match(/^(\d+\.)\s+(.+)/);
        if (numMatch?.[1] && numMatch[2]) {
          return (
            <div key={`nm-${idx}`} className="flex items-start gap-1.5 pl-1">
              <span className="font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                {numMatch[1]}
              </span>
              <div className="flex-1 min-w-0">{renderInlineMarkdown(numMatch[2])}</div>
            </div>
          );
        }

        return <p key={`p-${idx}`}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

export default function ClassroomAdaptiveMaterialView({ materialId }: { materialId: string }) {
  const [data, setData] = useState<AdaptiveMaterialPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [completedStages, setCompletedStages] = useState<number[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizScore, setQuizScore] = useState<number | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState("");
  const [isChatting, setIsChatting] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Halo! Materi dosen ini sudah siap dipelajari secara adaptif tanpa perlu upload ulang. Tanyakan bagian mana pun yang belum kamu pahami.",
    },
  ]);

  const loadMaterial = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/materials/${encodeURIComponent(materialId)}/adaptive`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        success: boolean;
        message?: string;
        data?: AdaptiveMaterialPayload;
      };
      if (res.ok && json.success && json.data) {
        setData(json.data);
      } else {
        setError(json.message || "Gagal memuat materi adaptif.");
      }
    } catch {
      setError("Terjadi kesalahan jaringan saat memuat materi.");
    } finally {
      setIsLoading(false);
    }
  }, [materialId]);

  useEffect(() => {
    loadMaterial();
  }, [loadMaterial]);

  const stages: LearningStage[] = data?.analysis?.learningStages || data?.analysis?.stages || [];
  const quizzes: QuizQuestionItem[] = data?.analysis?.quiz || data?.analysis?.quizzes || [];
  const rawSummary = data?.analysis?.summary;
  const summaryObj: SummaryObject | null =
    rawSummary && typeof rawSummary === "object" ? rawSummary : null;
  const summaryText = cleanInstitutionalNoise(
    toSafeText(
      rawSummary,
      toSafeText(
        data?.analysis?.overview,
        "Pelajari tahapan materi di bawah ini dan tanyakan AI Tutor bila ada konsep yang perlu diperjelas.",
      ),
    ),
  );
  const keyTakeaways = Array.isArray(summaryObj?.keyTakeaways)
    ? summaryObj.keyTakeaways
        .map((item) => cleanInstitutionalNoise(toSafeText(item)))
        .filter(Boolean)
    : [];
  const keyPoints = Array.isArray(summaryObj?.keyPoints)
    ? summaryObj.keyPoints.map((item) => cleanInstitutionalNoise(toSafeText(item))).filter(Boolean)
    : [];

  const totalStages = Math.max(stages.length, 1);
  const progressPercent = Math.min(100, Math.round((completedStages.length / totalStages) * 100));

  const persistProgress = async (
    nextStages: number[],
    activity?: {
      type: string;
      title: string;
      description: string;
      xpEarned?: number;
      score?: number;
    },
  ) => {
    if (!data) return;
    const pct = Math.min(100, Math.round((nextStages.length / totalStages) * 100));
    try {
      await fetch("/api/user/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classroomId: data.classroomId,
          moduleKey: data.moduleKey,
          moduleTitle: data.title,
          completedStageIds: nextStages,
          progressPercent: pct,
          xpDelta: activity?.xpEarned || 0,
          activity,
        }),
      });
      setSyncNotice(`Progres ${pct}% tersinkronisasi ke dosen`);
      setTimeout(() => setSyncNotice(null), 2500);
    } catch {
      // silent
    }
  };

  const toggleStage = (stageNum: number, stageTitle: string) => {
    const exists = completedStages.includes(stageNum);
    const next = exists
      ? completedStages.filter((n) => n !== stageNum)
      : [...completedStages, stageNum];
    setCompletedStages(next);
    persistProgress(next, {
      type: "module_step",
      title: `${exists ? "Meninjau ulang" : "Menyelesaikan"}: ${stageTitle}`,
      description: `Pada materi kelas "${data?.title || "Materi"}".`,
      xpEarned: exists ? 0 : 20,
    });
  };

  const handleSubmitQuiz = () => {
    if (quizzes.length === 0) return;
    let correct = 0;
    quizzes.forEach((q, idx) => {
      if (quizAnswers[idx] === q.correctIndex) correct += 1;
    });
    const score = Math.round((correct / quizzes.length) * 100);
    setQuizScore(score);
    persistProgress(completedStages, {
      type: "quiz_completed",
      title: `Kuis Adaptif: ${data?.title || "Materi Kelas"}`,
      description: `Menjawab benar ${correct} dari ${quizzes.length} soal.`,
      xpEarned: score >= 70 ? 50 : 15,
      score,
    });
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !data || isChatting) return;
    const prompt = chatInput.trim();
    setChatInput("");
    setMessages((prev) => [...prev, { role: "user", text: prompt }]);
    setIsChatting(true);

    try {
      const res = await fetch("/api/modul/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moduleId: data.moduleKey,
          moduleTitle: data.title,
          moduleOverview: summaryText,
          contentSample: data.contentSample,
          message: prompt,
        }),
      });
      const json = (await res.json()) as { reply?: string; answer?: string; response?: string };
      const reply =
        json.reply ||
        json.answer ||
        json.response ||
        "Maaf, AI Tutor belum bisa menjawab saat ini.";
      setMessages((prev) => [...prev, { role: "assistant", text: reply }]);
      persistProgress(completedStages, {
        type: "ai_tutor_chat",
        title: `Tanya AI Tutor: ${data.title}`,
        description: prompt.slice(0, 140),
        xpEarned: 10,
      });
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Koneksi ke AI Tutor terputus. Coba ulangi beberapa saat lagi.",
        },
      ]);
    } finally {
      setIsChatting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Sparkles className="w-6 h-6 text-indigo-500 mx-auto animate-pulse" />
          <p className="text-sm font-medium text-black dark:text-white">
            Menyiapkan ruang belajar adaptif dari materi dosen...
          </p>
          <p className="text-xs text-neutral-500">
            Mengekstrak isi dokumen dan menyusun tahapan belajar otomatis.
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-center p-6">
        <div className="bg-white dark:bg-[#111113] border border-black/10 dark:border-white/10 rounded-3xl p-8 max-w-md text-center space-y-4">
          <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
            {error || "Materi tidak ditemukan."}
          </p>
          <Link
            href="/ruang-kelas"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Ruang Kelas</span>
          </Link>
        </div>
      </div>
    );
  }

  const canPreviewInline =
    data.mimeType === "application/pdf" ||
    data.mimeType.startsWith("image/") ||
    data.mimeType.startsWith("text/");

  return (
    <div className="bg-[#FAFAFA] dark:bg-[#09090B] text-black dark:text-white min-h-screen flex flex-col font-['Inter',sans-serif] antialiased">
      {/* Header */}
      <header className="bg-white/90 dark:bg-[#0B0B0D]/90 backdrop-blur-md border-b border-black/8 dark:border-white/10 sticky top-0 z-20 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-0.5">
              <span>Ruang Kelas</span>
              <span>/</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                Belajar Adaptif
              </span>
              {syncNotice && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 normal-case">
                  {syncNotice}
                </span>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-medium text-black dark:text-white truncate">
              {data.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle compact />
            {canPreviewInline && (
              <a
                href={`/api/materials/${data.materialId}/download`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs font-medium text-black dark:text-white"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>File Asli</span>
              </a>
            )}
            <a
              href={`/api/materials/${data.materialId}/download?download=1`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs font-medium text-black dark:text-white"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh</span>
            </a>
            <Link
              href="/ruang-kelas"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-8 w-full grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Summary, Stages, Quiz */}
        <div className="lg:col-span-2 space-y-6">
          {/* Progress & Summary Card */}
          <div className="bg-white dark:bg-[#111113] rounded-3xl p-6 border border-black/8 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-sm font-semibold">Ringkasan Adaptif Materi</h2>
              </div>
              <span className="text-xs font-mono px-3 py-1 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10">
                Progres: {progressPercent}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-black dark:bg-white transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {summaryText}
            </p>
            {(keyTakeaways.length > 0 || keyPoints.length > 0) && (
              <div className="pt-2 border-t border-black/6 dark:border-white/10 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  Poin Penting
                </div>
                <ul className="space-y-1.5 list-disc list-inside text-xs text-neutral-700 dark:text-neutral-300">
                  {[...keyTakeaways, ...keyPoints].slice(0, 6).map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Learning Stages Checklist */}
          <div className="bg-white dark:bg-[#111113] rounded-3xl p-6 border border-black/8 dark:border-white/10 space-y-4">
            <div>
              <h2 className="text-sm font-semibold">Tahapan Belajar Adaptif</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Centang setiap tahap yang sudah selesai agar progres Anda tercatat di dashboard
                dosen.
              </p>
            </div>
            <div className="space-y-3">
              {(stages.length > 0
                ? stages
                : [
                    {
                      id: 1,
                      title: "Memahami Konsep Utama",
                      description: `Baca ringkasan & file asli "${data.fileName}".`,
                    },
                    {
                      id: 2,
                      title: "Diskusi & Pendalaman Bersama AI Tutor",
                      description: "Tanyakan contoh kasus atau bagian yang masih membingungkan.",
                    },
                    {
                      id: 3,
                      title: "Evaluasi Mandiri",
                      description: "Selesaikan pertanyaan kuis active recall.",
                    },
                  ]
              ).map((stage, idx) => {
                const stageNum = stage.id ?? idx + 1;
                const stageTitle = toSafeText(stage.title, `Tahap ${stageNum}`);
                const stageDesc = toSafeText(stage.description || stage.summary);
                const done = completedStages.includes(stageNum);
                return (
                  <button
                    key={stageNum}
                    type="button"
                    onClick={() => toggleStage(stageNum, stageTitle)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all flex items-start gap-3 cursor-pointer ${
                      done
                        ? "bg-emerald-500/10 border-emerald-500/30"
                        : "bg-[#FAFAFA] dark:bg-neutral-900 border-black/8 dark:border-white/10 hover:border-black/25 dark:hover:border-white/25"
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                        done
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : "border-black/25 dark:border-white/25"
                      }`}
                    >
                      {done && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-black dark:text-white">
                        {stageTitle}
                      </div>
                      {stageDesc && (
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
                          {stageDesc}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Quiz if available */}
          {quizzes.length > 0 && (
            <div className="bg-white dark:bg-[#111113] rounded-3xl p-6 border border-black/8 dark:border-white/10 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Kuis Active Recall</h2>
                {quizScore !== null && (
                  <span className="inline-flex items-center gap-1 text-xs font-mono px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Skor: {quizScore}/100
                  </span>
                )}
              </div>
              <div className="space-y-4">
                {quizzes.map((q, qIdx) => (
                  <div
                    key={q.question}
                    className="p-4 rounded-2xl bg-[#FAFAFA] dark:bg-neutral-900 border border-black/6 dark:border-white/10 space-y-2.5"
                  >
                    <p className="text-xs font-medium text-black dark:text-white">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, oIdx) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs border transition-colors cursor-pointer ${
                            quizAnswers[qIdx] === oIdx
                              ? "bg-black dark:bg-white text-white dark:text-black border-black dark:border-white"
                              : "bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-black/10 dark:border-white/10"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleSubmitQuiz}
                className="px-5 py-2.5 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-medium cursor-pointer"
              >
                Kirim Jawaban &amp; Catat Skor
              </button>
            </div>
          )}
        </div>

        {/* Right col: AI Tutor Chat */}
        <div className="bg-white dark:bg-[#111113] rounded-3xl border border-black/8 dark:border-white/10 flex flex-col h-[560px] lg:sticky lg:top-24 overflow-hidden">
          <div className="px-5 py-4 border-b border-black/8 dark:border-white/10 flex items-center gap-2">
            <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-xs font-semibold">AI Tutor Materi Kelas</h2>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg, idx) => (
              <div
                key={`${msg.role}-${idx}`}
                className={`p-3.5 rounded-2xl text-xs leading-relaxed ${
                  msg.role === "user"
                    ? "bg-black dark:bg-white text-white dark:text-black ml-8"
                    : "bg-[#F4F4F6] dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 mr-4"
                }`}
              >
                {msg.role === "assistant" ? <FormattedAiMessage text={msg.text} /> : msg.text}
              </div>
            ))}
            {isChatting && (
              <p className="text-[11px] text-neutral-500 px-2">AI Tutor sedang menjawab...</p>
            )}
          </div>
          <form
            onSubmit={handleSendChat}
            className="p-3 border-t border-black/8 dark:border-white/10 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Tanyakan isi materi ini..."
              className="flex-1 px-3.5 py-2 rounded-full bg-[#F4F4F6] dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-xs text-black dark:text-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={isChatting}
              className="p-2 rounded-full bg-black dark:bg-white text-white dark:text-black cursor-pointer disabled:opacity-50"
              aria-label="Kirim pertanyaan"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
