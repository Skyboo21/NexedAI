// app/api/dosen/classrooms/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "../../../../src/lib/server/authHelper";
import { createClassroom, listDosenClassrooms } from "../../../../src/lib/server/monitoringDb";

export const dynamic = "force-dynamic";

const CreateClassroomSchema = z.object({
  name: z.string().min(3, "Nama kelas minimal 3 karakter").max(100),
  description: z.string().max(300).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }
    if (user.role !== "dosen" && user.role !== "admin") {
      return NextResponse.json({ success: false, message: "Akses khusus dosen." }, { status: 403 });
    }

    const classrooms = await listDosenClassrooms(user.id);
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
    if (user.role !== "dosen" && user.role !== "admin") {
      return NextResponse.json({ success: false, message: "Akses khusus dosen." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = CreateClassroomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Data kelas tidak valid." },
        { status: 400 },
      );
    }

    const created = await createClassroom({
      dosenId: user.id,
      dosenName: user.name,
      name: parsed.data.name,
      description: parsed.data.description,
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal membuat kelas baru.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
