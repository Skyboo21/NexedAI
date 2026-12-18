// app/(dosen)/layout.tsx
import type React from "react";
import AppSidebar from "../../src/components/AppSidebar";

export const metadata = {
  title: "Portal Dosen - NexedAI",
  description: "Monitoring analitik penguasaan materi dan status performa mahasiswa",
};

export default function DosenLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-black dark:text-white flex flex-col md:flex-row font-['Inter',sans-serif] antialiased transition-colors duration-200">
      <AppSidebar
        userRole="dosen"
        portalTitle="Portal Dosen"
        portalSubtitle="D3 Teknik Informatika SV UNS"
        userStatusTitle="Dosen Pengampu Aktif"
        userStatusSubtitle="Algoritma & Pemrograman (Kelas TI-A)"
        navItems={[
          {
            label: "Analitik Kelas",
            href: "/dosen-dashboard",
            badge: "Live",
            badgeColor: "emerald",
          },
          {
            label: "Alert Mahasiswa",
            href: "/dosen-dashboard#alerts",
            badge: "2 Alert",
            badgeColor: "rose",
          },
          { label: "Distribusi Nilai", href: "/dosen-dashboard#distribusi" },
          { label: "Profil Dosen", href: "/profil" },
        ]}
      />

      {/* Main Page Content */}
      <main className="flex-1 min-w-0 bg-transparent">{children}</main>
    </div>
  );
}
