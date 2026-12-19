// app/api/dosen/seed/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "../../../../src/lib/server/authHelper";
import { seedDemoClassroomData } from "../../../../src/lib/server/monitoringDb";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }
    if (user.role !== "dosen" && user.role !== "admin") {
      return NextResponse.json({ success: false, message: "Akses khusus dosen." }, { status: 403 });
    }

    const classroom = await seedDemoClassroomData({
      dosenId: user.id,
      dosenName: user.name,
    });

    return NextResponse.json({
      success: true,
      message: `Kelas demo "${classroom.name}" (Kode: ${classroom.code}) berhasil disiapkan!`,
      data: classroom,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal membuat data demo kelas.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
