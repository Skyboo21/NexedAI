// app/api/mahasiswa/classrooms/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "../../../../src/lib/server/authHelper";
import {
  joinClassroomByCode,
  leaveClassroom,
  listStudentClassrooms,
} from "../../../../src/lib/server/monitoringDb";

export const dynamic = "force-dynamic";

const JoinClassroomSchema = z.object({
  code: z.string().min(3, "Kode kelas wajib diisi").max(24),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const classrooms = await listStudentClassrooms(user.id);
    return NextResponse.json({ success: true, data: classrooms });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat daftar kelas.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const body = await request.json();
    const parsed = JoinClassroomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Kode kelas tidak valid." },
        { status: 400 },
      );
    }

    const result = await joinClassroomByCode({
      studentId: user.id,
      studentName: user.name,
      studentEmail: user.email,
      nim: user.nimOrNip,
      code: parsed.data.code,
    });

    return NextResponse.json({
      success: true,
      alreadyJoined: result.alreadyJoined,
      message: result.alreadyJoined
        ? `Anda sudah terdaftar di kelas ${result.classroom.name}.`
        : `Berhasil bergabung ke kelas ${result.classroom.name}!`,
      data: result.classroom,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal bergabung ke kelas.";
    const status = message.includes("tidak ditemukan") ? 404 : 500;
    return NextResponse.json({ success: false, message }, { status });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const classroomId = searchParams.get("classroomId") || "";
    if (!classroomId) {
      return NextResponse.json(
        { success: false, message: "classroomId wajib diisi." },
        { status: 400 },
      );
    }

    await leaveClassroom({ studentId: user.id, classroomId });
    return NextResponse.json({ success: true, message: "Berhasil keluar dari kelas." });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal keluar dari kelas.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
