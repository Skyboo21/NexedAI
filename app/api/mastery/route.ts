// app/api/mastery/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "../../../src/lib/server/authHelper";
import { getDosenMonitoringData } from "../../../src/lib/server/monitoringDb";
import { fetchStudentMasteryApi } from "../../../src/services/apiService";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest | Request) {
  try {
    const user = "cookies" in request ? await getSessionUser(request as NextRequest) : null;

    if (user && (user.role === "dosen" || user.role === "admin")) {
      const monitoring = await getDosenMonitoringData({ dosenId: user.id });
      if (monitoring.students.length > 0) {
        const realMastery = monitoring.students.map((s, idx) => ({
          id: s.detail.id || idx + 1,
          name: s.name,
          topic: s.currentStageTitle,
          mastery: s.progressPercent,
          status:
            s.status === "Tuntas"
              ? "Aman"
              : s.status === "Sedang Belajar"
                ? "Perlu Perhatian"
                : "Berisiko",
        }));
        return NextResponse.json({
          success: true,
          source: monitoring.source,
          data: realMastery,
        });
      }
    }

    const data = await fetchStudentMasteryApi();
    return NextResponse.json({
      success: true,
      source: "fallback",
      data,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal memuat matriks penguasaan.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
