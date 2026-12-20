"use client";

import { useRouter } from "next/navigation";
import type React from "react";
import { useState } from "react";
import { type Role, useAuthStore } from "../store/authStore";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [activeRole, setActiveRole] = useState<Role | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const login = useAuthStore((state) => state.login);
  const router = useRouter();

  const performRedirect = (targetPath: string) => {
    if (typeof window !== "undefined") {
      window.location.href = targetPath;
    } else {
      router.push(targetPath);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setIsLoading(true);
    login(email, activeRole || undefined);

    const lower = email.toLowerCase();
    let target = "/dashboard";
    if (lower.includes("admin") || activeRole === "admin") {
      target = "/admin-dashboard";
    } else if (lower.includes("dosen") || activeRole === "dosen") {
      target = "/dosen-dashboard";
    }

    performRedirect(target);
  };

  void setActiveRole;

  return (
    <div className="bg-[#F8FAFC] bento-bg-grid text-slate-900 min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-12 relative font-['Outfit'] antialiased">
      <main className="w-full max-w-md p-8 sm:p-10 bg-white border border-slate-200/80 rounded-3xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.08)] transition-all duration-300 relative z-10 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 bg-indigo-600 text-white rounded-2xl mx-auto flex items-center justify-center font-bold text-base shadow-sm shadow-indigo-200 mb-3">
            NX
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Selamat Datang</h1>
          <p className="text-slate-500 text-xs font-medium">
            Masuk ke platform pembelajaran adaptif <strong>NEXED AI</strong>
          </p>
        </div>

        {/* Manual Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="login-email-input"
              className="block text-slate-500 font-medium text-xs uppercase tracking-wider mb-1.5"
            >
              Email Pengguna
            </label>
            <input
              id="login-email-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200/80 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 focus:outline-none text-slate-900 text-xs transition-colors placeholder-slate-400"
              placeholder="contoh: mahasiswa@nexed.ai"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label
                htmlFor="login-password-input"
                className="block text-slate-500 font-medium text-xs uppercase tracking-wider"
              >
                Kata Sandi
              </label>
            </div>
            <input
              id="login-password-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200/80 rounded-xl focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600 focus:outline-none text-slate-900 text-xs transition-colors placeholder-slate-400"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-xl shadow-sm shadow-indigo-200 transition-colors flex justify-center items-center text-xs cursor-pointer"
          >
            {isLoading ? "Sedang Mengalihkan..." : "Masuk ke Sistem"}
          </button>
        </form>
      </main>
    </div>
  );
}
