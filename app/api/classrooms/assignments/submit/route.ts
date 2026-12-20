// app/api/classrooms/assignments/submit/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/server/authHelper";
import { reviewAssignmentSubmission, submitClassroomAssignment } from "@/lib/server/monitoringDb";

export const dynamic = "force-dynamic";

const SubmitSchema = z.object({
  assignmentId: z.string().min(1, "assignmentId wajib diisi"),
  content: z.string().min(3, "Jawaban atau tautan tugas minimal 3 karakter").max(5000),
});

const ReviewSchema = z.object({
  submissionId: z.string().min(1, "submissionId wajib diisi"),
  status: z.enum(["Dikumpulkan", "Dinilai", "Perlu Revisi"]),
  feedback: z.string().max(1000).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const body = await request.json();
    const parsed = SubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Isian tugas tidak valid." },
        { status: 400 },
      );
    }

    const submission = await submitClassroomAssignment({
      assignmentId: parsed.data.assignmentId,
      studentId: user.id,
      content: parsed.data.content,
    });

    return NextResponse.json({
      success: true,
      message: "Tugas berhasil dikumpulkan!",
      data: submission,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mengumpulkan tugas.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 });
    }
    if (user.role !== "dosen" && user.role !== "admin") {
      return NextResponse.json({ success: false, message: "Akses khusus dosen." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = ReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: parsed.error.issues[0]?.message || "Data review tidak valid." },
        { status: 400 },
      );
    }

    const ok = await reviewAssignmentSubmission({
      submissionId: parsed.data.submissionId,
      status: parsed.data.status,
      feedback: parsed.data.feedback,
    });

    return NextResponse.json({
      success: ok,
      message: ok ? "Status pengumpulan diperbarui." : "Pengumpulan tidak ditemukan.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan review tugas.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
