// src/components/AppSidebar.tsx
"use client";

import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  FileText,
  GraduationCap,
  History,
  LayoutDashboard,
  Lock,
  Menu,
  Network,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import LogoutButton from "./LogoutButton";
import ThemeToggle from "./ThemeToggle";

export interface NavItem {
  label: string;
  href: string;
  icon?: React.ReactNode | string;
  badge?: string;
  badgeColor?: "indigo" | "emerald" | "amber" | "rose";
}

interface AppSidebarProps {
  userRole?: "mahasiswa" | "dosen" | "admin";
  portalTitle: string;
  portalSubtitle: string;
  userStatusTitle: string;
  userStatusSubtitle: string;
  navItems: NavItem[];
}

function getNavIcon(item: NavItem, isActive: boolean) {
  if (item.icon && typeof item.icon !== "string") {
    return item.icon;
  }

  const labelLower = item.label.toLowerCase();
  const hrefLower = item.href.toLowerCase();

  const iconClass = `w-4 h-4 shrink-0 transition-colors ${
    isActive
      ? "text-white dark:text-black"
      : "text-slate-500 dark:text-neutral-400 group-hover:text-indigo-600 dark:group-hover:text-white"
  }`;

  if (labelLower.includes("beranda") || hrefLower === "/dashboard") {
    return <LayoutDashboard className={iconClass} />;
  }
  if (labelLower.includes("kelas")) {
    return <GraduationCap className={iconClass} />;
  }
  if (labelLower.includes("mandiri")) {
    return <Lock className={iconClass} />;
  }
  if (labelLower.includes("modul") || hrefLower.startsWith("/modul")) {
    return (
      <BookOpen
        className={`w-4 h-4 shrink-0 transition-colors ${isActive ? "text-white dark:text-black" : "text-indigo-600 dark:text-indigo-400"}`}
      />
    );
  }
  if (labelLower.includes("peta") || hrefLower.includes("peta")) {
    return <Network className={iconClass} />;
  }
  if (
    labelLower.includes("riwayat") ||
    hrefLower.includes("riwayat") ||
    labelLower.includes("aktivitas")
  ) {
    return <History className={iconClass} />;
  }
  if (labelLower.includes("profil") || hrefLower.includes("profil")) {
    return <UserCircle2 className={iconClass} />;
  }
  if (labelLower.includes("analitik") || hrefLower === "/dosen-dashboard") {
    return <BarChart3 className={iconClass} />;
  }
  if (labelLower.includes("alert") || hrefLower.includes("alert")) {
    return (
      <AlertTriangle
        className={`w-4 h-4 shrink-0 transition-colors ${isActive ? "text-white dark:text-black" : "text-amber-500 dark:text-amber-400"}`}
      />
    );
  }
  if (
    labelLower.includes("distribusi") ||
    hrefLower.includes("distribusi") ||
    labelLower.includes("nilai")
  ) {
    return <TrendingUp className={iconClass} />;
  }
  if (labelLower.includes("pengguna") || hrefLower === "/admin-dashboard") {
    return <Users className={iconClass} />;
  }
  if (labelLower.includes("konfigurasi") || hrefLower.includes("config")) {
    return <Settings className={iconClass} />;
  }

  return <FileText className={iconClass} />;
}

export default function AppSidebar({
  userRole = "mahasiswa",
  portalTitle,
  portalSubtitle,
  userStatusTitle,
  userStatusSubtitle,
  navItems,
}: AppSidebarProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const getRoleBadgeColor = () => {
    switch (userRole) {
      case "dosen":
        return "text-black dark:text-neutral-200 bg-[#F4F4F6] dark:bg-neutral-900 border-black/15 dark:border-white/10";
      case "admin":
        return "text-black dark:text-neutral-200 bg-[#F4F4F6] dark:bg-neutral-900 border-black/20 dark:border-white/15 font-bold";
      default:
        return "text-black dark:text-neutral-200 bg-[#F4F4F6] dark:bg-neutral-900 border-black/15 dark:border-white/10";
    }
  };

  const getLogoBadge = () => {
    switch (userRole) {
      case "admin":
        return <ShieldCheck className="w-5 h-5 text-white" />;
      default:
        return (
          <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none">
            <rect
              x="4"
              y="5"
              width="7"
              height="14"
              rx="3.5"
              fill="currentColor"
              transform="rotate(-35 7.5 12)"
            />
            <rect
              x="13"
              y="5"
              width="7"
              height="14"
              rx="3.5"
              fill="currentColor"
              transform="rotate(-35 16.5 12)"
            />
          </svg>
        );
    }
  };

  return (
    <>
      {/* Mobile Top Header Bar (Only visible on small screens < md) */}
      <header className="md:hidden sticky top-0 z-40 bg-white/95 dark:bg-[#0B0B0D]/95 backdrop-blur-md border-b border-black/8 dark:border-white/10 px-4 py-3 flex items-center justify-between shadow-xs">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-black dark:bg-white flex items-center justify-center font-bold text-white dark:text-black text-xs shadow-sm">
            {getLogoBadge()}
          </div>
          <div>
            <h1 className="text-sm font-semibold text-black dark:text-white leading-none">
              NEXED AI
            </h1>
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
              {portalTitle}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            className="p-2 rounded-xl bg-[#F4F4F6] dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-black dark:text-white text-xs font-medium border border-black/10 dark:border-white/10 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            {mobileMenuOpen ? (
              <>
                <X className="w-4 h-4" />
                <span>Tutup</span>
              </>
            ) : (
              <>
                <Menu className="w-4 h-4" />
                <span>Menu</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Menu Dropdown Backdrop */}
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Tutup menu navigasi samping"
          onClick={() => setMobileMenuOpen(false)}
          className="md:hidden fixed inset-0 z-30 bg-black/40 backdrop-blur-xs w-full h-full border-none cursor-default p-0 m-0"
        />
      )}

      {/* Main Sidebar: Bento Docked on Desktop, Drawer on Mobile */}
      <aside
        className={`
          fixed md:sticky top-0 left-0 z-35 md:z-30
          w-72 md:w-64 lg:w-68 h-screen
          bg-white dark:bg-[#0B0B0D] border-r border-black/8 dark:border-white/10
          flex flex-col justify-between
          p-5 shrink-0 shadow-xs md:shadow-none
          transition-all duration-300 ease-in-out
          overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden
          ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
        aria-label={`Sidebar Navigasi ${portalTitle}`}
      >
        <div className="space-y-6">
          {/* Logo & Platform Brand */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-black dark:bg-white flex items-center justify-center font-bold text-white dark:text-black shadow-sm text-sm shrink-0">
                {getLogoBadge()}
              </div>
              <div>
                <h2 className="text-base font-semibold text-black dark:text-white tracking-tight leading-none">
                  NEXED AI
                </h2>
                <span
                  className={`inline-block mt-1 text-[10px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-full border ${getRoleBadgeColor()}`}
                >
                  {portalTitle}
                </span>
              </div>
            </div>

            {/* Mobile close button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden p-1.5 rounded-xl text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              aria-label="Tutup sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Subtitle / Department note */}
          <div className="px-3 py-2 bg-[#F4F4F6] dark:bg-neutral-900 border border-black/5 dark:border-white/10 rounded-xl text-[11px] text-neutral-600 dark:text-neutral-400 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-black dark:bg-white shrink-0" />
            <span className="truncate font-normal">{portalSubtitle}</span>
          </div>

          {/* Navigation Links */}
          <nav aria-label="Menu Utama" className="space-y-1.5 pt-1">
            {navItems.map((item) => {
              const currentPath = pathname || "";
              const isActive = item.href.includes("#")
                ? false
                : item.href === "/dashboard" ||
                    item.href === "/dosen-dashboard" ||
                    item.href === "/admin-dashboard"
                  ? currentPath === item.href
                  : currentPath.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`group relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-all border ${
                    isActive
                      ? "bg-black dark:bg-white border-black dark:border-white text-white dark:text-black font-medium shadow-xs"
                      : "text-neutral-600 dark:text-neutral-400 border-transparent hover:text-black dark:hover:text-white hover:bg-[#F4F4F6] dark:hover:bg-neutral-900 hover:border-black/5 dark:hover:border-white/10"
                  }`}
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <span className="shrink-0" aria-hidden="true">
                      {getNavIcon(item, isActive)}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                        isActive
                          ? "bg-neutral-800 dark:bg-neutral-200 text-white dark:text-black border-white/20 dark:border-black/10"
                          : "bg-[#F4F4F6] dark:bg-neutral-900 text-black dark:text-neutral-200 border-black/10 dark:border-white/10"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer Sidebar: Theme Toggle, User Status & Logout */}
        <div className="pt-4 border-t border-black/8 dark:border-white/10 space-y-2.5 mt-6">
          <div className="p-3 bg-[#F4F4F6] dark:bg-neutral-900 rounded-2xl border border-black/8 dark:border-white/10 text-[11px] text-neutral-600 dark:text-neutral-400">
            <div className="flex items-center space-x-1.5 font-semibold text-black dark:text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{userStatusTitle}</span>
            </div>
            <p className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
              {userStatusSubtitle}
            </p>
          </div>

          <ThemeToggle />
          <LogoutButton />
        </div>
      </aside>
    </>
  );
}
