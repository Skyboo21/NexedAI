// app/api/dosen/monitoring/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "../../../../src/lib/server/authHelper";
import { getDosenMonitoringData } from "../../../../src/lib/server/monitoringDb";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }
    if (user.role !== "dosen" && user.role !== "admin") {
      return NextResponse.json({ success: false, message: "Akses khusus dosen." }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const classroomId = searchParams.get("classroomId");

    const data = await getDosenMonitoringData({
      dosenId: user.id,
      classroomId,
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat telemetry monitoring dosen.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
