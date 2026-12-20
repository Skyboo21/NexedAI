// app/api/classrooms/assignments/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/server/authHelper";
import {
  createClassroomAssignment,
  deleteClassroomAssignment,
  listClassroomAssignments,
} from "@/lib/server/monitoringDb";

export const dynamic = "force-dynamic";

const CreateAssignmentSchema = z.object({
  classroomId: z.string().min(1, "classroomId wajib diisi"),
  title: z.string().min(3, "Judul tugas minimal 3 karakter").max(150),
  description: z.string().min(3, "Deskripsi tugas minimal 3 karakter").max(2000),
  dueDate: z.string().nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const classroomId = request.nextUrl.searchParams.get("classroomId") || "";
    if (!classroomId) {
      return NextResponse.json(
        { success: false, message: "classroomId wajib diisi." },
        { status: 400 },
      );
    }

    const data = await listClassroomAssignments({
      classroomId,
      userId: user.id,
      userRole: user.role,
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat daftar tugas.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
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

    const body = await request.json();
    const parsed = CreateAssignmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Data tugas tidak valid." },
        { status: 400 },
      );
    }

    const created = await createClassroomAssignment({
      classroomId: parsed.data.classroomId,
      dosenId: user.id,
      title: parsed.data.title,
      description: parsed.data.description,
      dueDate: parsed.data.dueDate || null,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal membuat penugasan.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }
    if (user.role !== "dosen" && user.role !== "admin") {
      return NextResponse.json({ success: false, message: "Akses khusus dosen." }, { status: 403 });
    }

    const assignmentId = request.nextUrl.searchParams.get("assignmentId") || "";
    if (!assignmentId) {
      return NextResponse.json(
        { success: false, message: "assignmentId wajib diisi." },
        { status: 400 },
      );
    }

    await deleteClassroomAssignment({ assignmentId, dosenId: user.id });
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus tugas.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
