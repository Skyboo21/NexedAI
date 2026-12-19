// src/components/NexedDashboardModule.tsx
"use client";

import { ArrowRight, Network } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { LearningNode } from "../schemas/taskSchema";

interface NexedDashboardProps {
  initialNodes?: LearningNode[];
}

export const defaultNodes: LearningNode[] = [
  {
    id: 1,
    title: "Pengantar Logika & Algoritma",
    description: "Notasi pseudocode standar, perancangan flowchart, dan alur sekuensial program.",
    status: "completed",
    xp: 50,
  },
  {
    id: 2,
    title: "Struktur Kontrol & Percabangan",
    description: "Implementasi logika IF-ELSE bertingkat dan multiway branching switch-case.",
    status: "completed",
    xp: 75,
  },
  {
    id: 3,
    title: "Struktur Perulangan (Loops)",
    description:
      "Pemahaman for, while, do-while serta penanganan iterasi bersarang (nested loops).",
    status: "recommended",
    xp: 100,
  },
  {
    id: 4,
    title: "Array & Struktur Data Linear",
    description:
      "Alokasi memori larik 1-dimensi dan matriks 2-dimensi beserta operasi traversal data.",
    status: "locked",
    xp: 0,
  },
  {
    id: 5,
    title: "Fungsi, Parameter & Rekursi",
    description: "Modularisasi kode, passing by value/reference, dan pemanggilan fungsi rekursif.",
    status: "locked",
    xp: 0,
  },
];

export default function NexedDashboardModule({ initialNodes = defaultNodes }: NexedDashboardProps) {
  const [nodes, setNodes] = useState<LearningNode[]>(initialNodes);
  const [filterStatus, setFilterStatus] = useState<"all" | "completed" | "recommended" | "locked">(
    "all",
  );
  const [selectedNode, setSelectedNode] = useState<LearningNode | null>(nodes[2] ?? null);
  const router = useRouter();

  useEffect(() => {
    try {
      const saved = localStorage.getItem("completed_topics");
      if (saved) {
        const completedIds: number[] = JSON.parse(saved);
        setNodes((prev) =>
          prev.map((n) => {
            if (completedIds.includes(n.id)) {
              return {
                ...n,
                status: "completed",
                xp: n.xp || (n.id === 4 ? 120 : n.id === 5 ? 150 : 100),
              };
            }
            return n;
          }),
        );
      }
    } catch {
      // safe fallback
    }
  }, []);

  const totalXp = nodes.reduce((sum, n) => (n.status === "completed" ? sum + n.xp : sum), 0);

  const filteredNodes = nodes.filter((n) => {
    if (filterStatus === "all") return true;
    return n.status === filterStatus;
  });

  return (
    <div className="bg-white dark:bg-[#111113] rounded-3xl border border-black/8 dark:border-white/10 p-6 md:p-8 shadow-xs hover:border-black/20 dark:hover:border-white/20 transition-all duration-300">
      {/* Header section */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <span className="bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-white border border-black/10 dark:border-white/10 font-mono text-xs px-3 py-1 rounded-full inline-block mb-2">
            Silabus Terstruktur
          </span>
          <h2 className="text-xl md:text-2xl font-light text-black dark:text-white tracking-tight">
            Peta Capaian Pembelajaran Modul
          </h2>
          <p className="text-xs md:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Tahapan penguasaan materi praktikum semester berdasarkan kurikulum vokasi TI UNS.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/peta-belajar"
            className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-black/10 dark:border-white/10 text-neutral-800 dark:text-neutral-200 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Network className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Peta Belajar Lengkap</span>
            <ArrowRight className="w-3 h-3 text-neutral-500 dark:text-neutral-400" />
          </Link>

          <div className="bg-black dark:bg-white text-white dark:text-black px-5 py-3 rounded-2xl shadow-xs flex items-center gap-3">
            <div>
              <div className="text-[10px] uppercase font-mono tracking-wider text-neutral-400 dark:text-neutral-600">
                Total XP Terkumpul
              </div>
              <div className="text-xl font-light text-white dark:text-black">{totalXp} XP</div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div
        className="flex gap-2 mb-6 flex-wrap"
        role="tablist"
        aria-label="Filter status peta belajar"
      >
        {(["all", "recommended", "completed", "locked"] as const).map((status) => {
          const isActive = filterStatus === status;
          return (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setFilterStatus(status)}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all border cursor-pointer ${
                isActive
                  ? "bg-black dark:bg-white text-white dark:text-black border-black dark:border-white shadow-xs"
                  : "bg-[#F4F4F6] dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-black/10 dark:border-white/10 hover:bg-neutral-200 dark:hover:bg-neutral-800 hover:text-black dark:hover:text-white"
              }`}
            >
              {status === "all" && "Semua Topik"}
              {status === "recommended" && "Rekomendasi"}
              {status === "completed" && "Selesai"}
              {status === "locked" && "Terkunci"}
            </button>
          );
        })}
      </div>

      {/* Main Grid: Left = Node list, Right = Selected Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 flex flex-col gap-3">
          {filteredNodes.map((node) => {
            const isSelected = selectedNode?.id === node.id;

            let badgeClass =
              "bg-[#F4F4F6] dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400 border-black/10 dark:border-white/10";
            let badgeText = "Terkunci";
            if (node.status === "recommended") {
              badgeClass =
                "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30";
              badgeText = "Perlu Penguatan";
            } else if (node.status === "completed") {
              badgeClass =
                "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30";
              badgeText = "Selesai";
            }

            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedNode(node)}
                className={`text-left p-4 rounded-2xl transition-all border cursor-pointer ${
                  isSelected
                    ? "border-black dark:border-white bg-neutral-50 dark:bg-neutral-900 shadow-xs ring-1 ring-black/10 dark:ring-white/15"
                    : "border-black/8 dark:border-white/10 bg-white dark:bg-[#111113] hover:border-black/20 dark:hover:border-white/25 hover:bg-neutral-50/50 dark:hover:bg-neutral-900/50"
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <h3 className="font-medium text-black dark:text-white text-sm">{node.title}</h3>
                  <span
                    className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border shrink-0 ${badgeClass}`}
                  >
                    {badgeText}
                  </span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                  {node.description}
                </p>
                <div className="mt-2 text-xs font-mono font-medium text-black dark:text-white flex items-center gap-1">
                  <span>{node.xp > 0 ? `+${node.xp} XP` : "0 XP"}</span>
                </div>
              </button>
            );
          })}
        </div>

        {selectedNode && (
          <div className="lg:col-span-2 bg-[#FAFAFA] dark:bg-neutral-900 border border-black/8 dark:border-white/10 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                Topik Terpilih
              </div>
              <h3 className="text-base font-light text-black dark:text-white mb-2">
                {selectedNode.title}
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed mb-4">
                {selectedNode.description}
              </p>

              <div className="bg-white dark:bg-[#111113] border border-black/8 dark:border-white/10 rounded-xl p-3.5 space-y-1 shadow-2xs">
                <div className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider">
                  Status Capaian
                </div>
                <div className="text-xs font-medium flex items-center gap-2">
                  {selectedNode.status === "recommended" && (
                    <span className="text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block" />
                      Perlu Penguatan Materi
                    </span>
                  )}
                  {selectedNode.status === "completed" && (
                    <span className="text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                      Materi Telah Tuntas
                    </span>
                  )}
                  {selectedNode.status === "locked" && (
                    <span className="text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 inline-block" />
                      Terkunci (Selesaikan Prasyarat)
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => router.push(`/modul/${selectedNode.id}`)}
              disabled={selectedNode.status === "locked"}
              className={`mt-6 w-full py-2.5 px-4 rounded-full text-xs font-medium transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs ${
                selectedNode.status === "locked"
                  ? "bg-neutral-100 dark:bg-neutral-800 text-neutral-400 cursor-not-allowed border border-neutral-200 dark:border-white/10"
                  : "bg-black dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-black"
              }`}
            >
              <span>
                {selectedNode.status === "locked"
                  ? "Modul Belum Terbuka"
                  : "Buka Modul Belajar &rarr;"}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
