// app/api/dosen/classrooms/materials/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "../../../../../src/lib/server/authHelper";
import {
  removeClassroomMaterial,
  uploadClassroomMaterial,
} from "../../../../../src/lib/server/monitoringDb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_FILE_BYTES = process.env.VERCEL ? 4 * 1024 * 1024 : 10 * 1024 * 1024; // 4 MB on Vercel Serverless, 10 MB locally

function inferMimeType(fileName: string, browserMime?: string): string {
  if (browserMime && browserMime !== "application/octet-stream") {
    return browserMime;
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx"))
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".pptx"))
    return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  if (lower.endsWith(".ppt")) return "application/vnd.ms-powerpoint";
  if (lower.endsWith(".xlsx"))
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
  if (lower.endsWith(".txt")) return "text/plain; charset=utf-8";
  if (lower.endsWith(".md")) return "text/markdown; charset=utf-8";
  if (lower.endsWith(".csv")) return "text/csv; charset=utf-8";
  if (lower.endsWith(".zip")) return "application/zip";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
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

    const formData = await request.formData();
    const classroomId = String(formData.get("classroomId") || "").trim();
    const rawTitle = String(formData.get("title") || "").trim();
    const file = formData.get("file");

    if (!classroomId) {
      return NextResponse.json(
        { success: false, message: "classroomId wajib diisi." },
        { status: 400 },
      );
    }

    if (!file || typeof file === "string" || !("arrayBuffer" in file)) {
      return NextResponse.json(
        { success: false, message: "File materi wajib dipilih." },
        { status: 400 },
      );
    }

    const fileName =
      typeof (file as { name?: unknown }).name === "string"
        ? (file as { name: string }).name
        : "materi-kelas";
    const browserType =
      typeof (file as { type?: unknown }).type === "string"
        ? (file as { type: string }).type
        : undefined;

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0) {
      return NextResponse.json(
        { success: false, message: "File yang diunggah kosong." },
        { status: 400 },
      );
    }
    if (buffer.length > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          success: false,
          message: process.env.VERCEL
            ? "Ukuran file maksimal 4 MB di server produksi (Vercel)."
            : "Ukuran file maksimal 10 MB.",
        },
        { status: 400 },
      );
    }

    const title = rawTitle || fileName.replace(/\.[^/.]+$/, "");
    const mimeType = inferMimeType(fileName, browserType);

    const saved = await uploadClassroomMaterial({
      classroomId,
      dosenId: user.id,
      title,
      fileName,
      mimeType,
      fileData: buffer,
    });

    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mengunggah file materi.";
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
    const materialId = searchParams.get("materialId") || "";

    if (!classroomId || !materialId) {
      return NextResponse.json(
        { success: false, message: "classroomId dan materialId wajib diisi." },
        { status: 400 },
      );
    }

    await removeClassroomMaterial({ classroomId, dosenId: user.id, materialId });
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus materi.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
