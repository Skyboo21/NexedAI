"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export default function ThemeToggle({ compact = false, className = "" }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Ubah ke Mode Terang" : "Ubah ke Mode Gelap"}
      title={isDark ? "Ubah ke Mode Terang" : "Ubah ke Mode Gelap"}
      className={`inline-flex items-center justify-center gap-2 rounded-full border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white ${
        compact
          ? "p-2 bg-[#F4F4F6] hover:bg-neutral-200 text-black border-black/10 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-white dark:border-white/10"
          : "w-full px-3.5 py-2 text-xs font-medium bg-[#F4F4F6] hover:bg-neutral-200 text-black border-black/10 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:text-neutral-200 dark:border-white/10"
      } ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          {!compact && <span>Mode Terang</span>}
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-neutral-700 shrink-0" />
          {!compact && <span>Mode Gelap</span>}
        </>
      )}
    </button>
  );
}
