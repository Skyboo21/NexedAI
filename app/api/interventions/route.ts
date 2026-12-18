// app/api/interventions/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "../../../src/lib/server/authHelper";
import {
  createIntervention,
  listInterventionsForUser,
  updateInterventionStatus,
} from "../../../src/lib/server/monitoringDb";

export const dynamic = "force-dynamic";

export interface InterventionPayload {
  classroomId?: string | null;
  studentId?: string;
  studentName: string;
  moduleKey?: string | null;
  type: "Catatan Dosen" | "Penugasan Remedial" | "Jadwal Asistensi Lab";
  message: string;
  lecturerName?: string;
}

export async function POST(request: NextRequest | Request) {
  try {
    const user = "cookies" in request ? await getSessionUser(request as NextRequest) : null;
    const body: InterventionPayload = await request.json();

    if (!body.studentName || !body.message || !body.type) {
      return NextResponse.json(
        {
          success: false,
          message: "Data intervensi tidak lengkap.",
        },
        { status: 400 },
      );
    }

    const record = await createIntervention({
      classroomId: body.classroomId || null,
      studentId: body.studentId || body.studentName,
      studentName: body.studentName,
      dosenId: user?.id || "dosen-default",
      dosenName: body.lecturerName || user?.name || "Dosen Pengampu",
      moduleKey: body.moduleKey || null,
      type: body.type,
      message: body.message,
    });

    return NextResponse.json(
      {
        success: true,
        message: `Intervensi berhasil dikirim ke portal ${body.studentName}!`,
        data: {
          ...record,
          timestamp: record.createdAt,
          lecturerName: record.dosenName,
        },
      },
      { status: 201 },
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal memproses intervensi.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

export async function GET(request?: NextRequest | Request) {
  try {
    const user =
      request && "cookies" in request ? await getSessionUser(request as NextRequest) : null;
    if (!user) {
      return NextResponse.json({ success: true, data: [] });
    }

    const searchParams = request ? new URL(request.url).searchParams : new URLSearchParams();
    const studentId = searchParams.get("studentId") || undefined;

    const data = await listInterventionsForUser({
      userId: user.id,
      role: user.role,
      studentId,
    });

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal mengambil daftar intervensi.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const body = (await request.json()) as {
      id?: string;
      status?: "Belum Ditangani" | "Dalam Penanganan" | "Selesai Ditinjau";
    };

    if (!body.id || !body.status) {
      return NextResponse.json(
        { success: false, message: "id dan status wajib diisi." },
        { status: 400 },
      );
    }

    const updated = await updateInterventionStatus({
      id: body.id,
      status: body.status,
    });

    return NextResponse.json({
      success: updated,
      message: updated ? "Status intervensi diperbarui." : "Intervensi tidak ditemukan.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui status intervensi.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
