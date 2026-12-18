// app/api/dosen/classrooms/modules/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "../../../../../src/lib/server/authHelper";
import {
  addModuleToClassroom,
  removeModuleFromClassroom,
} from "../../../../../src/lib/server/monitoringDb";

export const dynamic = "force-dynamic";

const AddModuleSchema = z.object({
  classroomId: z.string().min(1, "ID kelas wajib diisi"),
  moduleKey: z.string().min(1, "Key modul wajib diisi"),
  moduleTitle: z.string().min(2, "Judul modul wajib diisi"),
});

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
    const parsed = AddModuleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Payload modul tidak valid.",
        },
        { status: 400 },
      );
    }

    const item = await addModuleToClassroom({
      classroomId: parsed.data.classroomId,
      dosenId: user.id,
      moduleKey: parsed.data.moduleKey,
      moduleTitle: parsed.data.moduleTitle,
    });

    return NextResponse.json({ success: true, data: item }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menambahkan modul ke kelas.";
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

    const { searchParams } = new URL(request.url);
    const classroomId = searchParams.get("classroomId") || "";
    const moduleKey = searchParams.get("moduleKey") || "";

    if (!classroomId || !moduleKey) {
      return NextResponse.json(
        { success: false, message: "classroomId dan moduleKey wajib diisi." },
        { status: 400 },
      );
    }

    await removeModuleFromClassroom({
      classroomId,
      dosenId: user.id,
      moduleKey,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus modul dari kelas.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
