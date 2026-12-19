// src/utils/apiConfig.ts

/**
 * Menentukan base URL API secara cerdas dan adaptif.
 * Di lingkungan browser produksi (seperti Vercel, domain publik non-localhost),
 * jika NEXT_PUBLIC_API_URL tidak diisi atau masih mengarah ke localhost/127.0.0.1,
 * kita gunakan relative path ("") agar panggilan langsung mengarah ke internal Next.js API routes
 * TANPA delay socket timeout 15-30 detik menghubung ke localhost:8000.
 */
export function getApiBaseUrl(): string {
  const envUrl = (process.env.NEXT_PUBLIC_FASTAPI_URL || process.env.NEXT_PUBLIC_API_URL)?.trim();

  if (!envUrl) return "";

  if (typeof window !== "undefined") {
    const hostname = window.location.hostname;
    const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1";

    if (!isLocalhost && (envUrl.includes("localhost") || envUrl.includes("127.0.0.1"))) {
      return "";
    }
  }

  return envUrl.replace(/\/+$/, "");
}

const INTERNAL_BFF_PREFIXES = [
  "/api/auth/",
  "/api/dosen/",
  "/api/mahasiswa/",
  "/api/interventions",
  "/api/mastery",
  "/api/activities",
  "/api/gamification/",
  "/api/user/",
  "/api/tasks",
];

/**
 * Fetcher cerdas: endpoint BFF Next.js (auth, kelas, monitoring, progress, mastery)
 * selalu langsung ke Next.js server tanpa delay FastAPI eksternal.
 */
export async function smartApiFetch(
  endpoint: string,
  init?: RequestInit,
  timeoutMs = 2500,
): Promise<Response> {
  const baseUrl = getApiBaseUrl();
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;

  const isInternalBff = INTERNAL_BFF_PREFIXES.some((prefix) => cleanEndpoint.startsWith(prefix));
  if (!baseUrl || isInternalBff) {
    return fetch(cleanEndpoint, { ...init, credentials: "include" });
  }

  const primaryUrl = `${baseUrl}${cleanEndpoint}`;

  // Jika di localhost atau ada backend URL eksternal, gunakan AbortController timeout pendek
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(primaryUrl, {
      ...init,
      signal: controller.signal,
    });
    clearTimeout(timer);
    // Jika backend eksternal belum memiliki endpoint tersebut (404), otomatis fallback ke Next.js internal API route
    if (res.status === 404) {
      return fetch(cleanEndpoint, init);
    }
    return res;
  } catch {
    clearTimeout(timer);
    // Fallback ke Next.js internal route jika terjadi network failure (offline, timeout, refused)
    return fetch(cleanEndpoint, init);
  }
}
