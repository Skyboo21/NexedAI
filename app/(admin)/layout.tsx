// app/(admin)/layout.tsx
import type React from "react";
import AppSidebar from "../../src/components/AppSidebar";

export const metadata = {
  title: "Portal Administrator - NexedAI",
  description: "Manajemen hak akses pengguna, pemantauan sistem, dan konfigurasi platform",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-black dark:text-white flex flex-col md:flex-row font-['Inter',sans-serif] antialiased transition-colors duration-200">
      <AppSidebar
        userRole="admin"
        portalTitle="Portal Admin"
        portalSubtitle="Sistem Kontrol Akses Terpusat"
        userStatusTitle="Super Administrator"
        userStatusSubtitle="Akses Penuh Konfigurasi & Audit"
        navItems={[
          { label: "Kelola Pengguna", href: "/admin-dashboard" },
          { label: "Konfigurasi Sistem", href: "/admin-dashboard#config" },
          { label: "Profil Admin", href: "/profil" },
        ]}
      />

      {/* Main Page Content */}
      <main className="flex-1 min-w-0 bg-transparent">{children}</main>
    </div>
  );
}
