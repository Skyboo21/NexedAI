// app/api/dosen/diagnosis/route.ts
import Groq from "groq-sdk";
import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "../../../../src/lib/server/authHelper";

export const dynamic = "force-dynamic";

interface DiagnosisRequest {
  studentName: string;
  topic?: string;
  mastery?: number;
  averageQuizScore?: number;
  activityLogs?: Array<{
    category: string;
    title: string;
    score: string;
    status: string;
    logDetail: string;
  }>;
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }
    if (user.role !== "dosen" && user.role !== "admin") {
      return NextResponse.json({ success: false, message: "Akses khusus dosen." }, { status: 403 });
    }

    const body = (await request.json()) as DiagnosisRequest;
    if (!body.studentName) {
      return NextResponse.json(
        { success: false, message: "Nama mahasiswa wajib diisi." },
        { status: 400 },
      );
    }

    const logsSummary = (body.activityLogs || [])
      .slice(0, 8)
      .map((l) => `- [${l.category} | ${l.status}] ${l.title} (Skor: ${l.score}): ${l.logDetail}`)
      .join("\n");

    const apiKey = process.env.GROQ_API_KEY?.trim();
    if (apiKey) {
      try {
        const groq = new Groq({ apiKey });
        const completion = await groq.chat.completions.create({
          model: "llama-3.3-70b-versatile",
          temperature: 0.3,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "Anda adalah asisten analisis pedagogi untuk dosen D3 Teknik Informatika. Balas HANYA JSON valid dengan 5 field: rootCause (string), cognitiveProfile (string), strugglingConcepts (array of strings max 4), recommendedPedagogy (string), suggestedRemedial (string). Gunakan bahasa Indonesia yang ringkas dan praktis.",
            },
            {
              role: "user",
              content: `Analisis mahasiswa berikut:
Nama: ${body.studentName}
Topik/Modul: ${body.topic || "Algoritma & Pemrograman"}
Progres Penguasaan: ${body.mastery ?? 0}%
Rata-rata Skor Kuis: ${body.averageQuizScore ?? 0}/100
Log Aktivitas:
${logsSummary || "- Belum ada log aktivitas detail."}`,
            },
          ],
        });

        const raw = completion.choices[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw) as {
            rootCause?: string;
            cognitiveProfile?: string;
            strugglingConcepts?: string[];
            recommendedPedagogy?: string;
            suggestedRemedial?: string;
          };
          if (parsed.rootCause && parsed.recommendedPedagogy) {
            return NextResponse.json({
              success: true,
              source: "groq",
              data: {
                rootCause: parsed.rootCause,
                cognitiveProfile:
                  parsed.cognitiveProfile || "Profil belajar adaptif berdasarkan aktivitas kelas.",
                strugglingConcepts: Array.isArray(parsed.strugglingConcepts)
                  ? parsed.strugglingConcepts.slice(0, 4)
                  : [body.topic || "Pemahaman Konsep Dasar"],
                recommendedPedagogy: parsed.recommendedPedagogy,
                suggestedRemedial:
                  parsed.suggestedRemedial || "Latihan terpandu & review modul kelas.",
              },
            });
          }
        }
      } catch {
        // Fallback ke rule-based jika Groq gagal / offline
      }
    }

    const score = body.averageQuizScore ?? 0;
    const mastery = body.mastery ?? 0;
    return NextResponse.json({
      success: true,
      source: "rule-based",
      data: {
        rootCause:
          score > 0 && score < 70
            ? `Skor kuis rata-rata (${score}/100) masih di bawah KKM 70 pada topik ${body.topic || "modul kelas"}.`
            : mastery < 50
              ? `Progres modul baru mencapai ${mastery}%, mahasiswa perlu dorongan untuk menyelesaikan tahap awal.`
              : `Progres belajar ${body.studentName} (${mastery}%) berjalan baik tanpa hambatan kritis.`,
        cognitiveProfile: (body.activityLogs || []).some((l) => l.category === "AI Chat")
          ? "Aktif memanfaatkan AI Tutor untuk klarifikasi konsep."
          : "Cenderung belajar langsung melalui materi dan kuis modul.",
        strugglingConcepts:
          score > 0 && score < 70
            ? [body.topic || "Evaluasi Kuis", "Penerapan Konsep Praktikum"]
            : ["Tidak ada kendala kritis terdeteksi"],
        recommendedPedagogy:
          score > 0 && score < 70
            ? "Berikan sesi asistensi singkat dan latihan bertahap pada bagian yang salah."
            : "Lanjutkan pemantauan berkala dan beri pengayaan studi kasus.",
        suggestedRemedial:
          score > 0 && score < 70
            ? `Review ulang materi ${body.topic || "kelas"} lalu ulangi Kuis Active Recall.`
            : "Lanjutkan ke tahap modul berikutnya.",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal membuat diagnosis AI.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
