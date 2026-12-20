// app/api/materials/[id]/download/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server/authHelper";
import { getClassroomMaterialFile, recordMaterialAccess } from "@/lib/server/monitoringDb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isInlinePreviewable(mimeType: string): boolean {
  return (
    mimeType === "application/pdf" || mimeType.startsWith("image/") || mimeType.startsWith("text/")
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> | { id: string } },
) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Silakan login terlebih dahulu." },
        { status: 401 },
      );
    }

    const resolvedParams = await Promise.resolve(context.params);
    const materialId = resolvedParams.id;
    const forceDownload = request.nextUrl.searchParams.get("download") === "1";

    const file = await getClassroomMaterialFile({
      materialId,
      userId: user.id,
      userRole: user.role,
    });

    if (!file) {
      return NextResponse.json(
        { success: false, message: "File materi tidak ditemukan." },
        { status: 404 },
      );
    }

    const dispositionType =
      !forceDownload && isInlinePreviewable(file.mimeType) ? "inline" : "attachment";
    const safeAsciiName = file.fileName.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
    const encodedName = encodeURIComponent(file.fileName);

    // Track progress automatically when a student opens or downloads a class material
    if (user.role === "mahasiswa") {
      await recordMaterialAccess({
        studentId: user.id,
        classroomId: file.classroomId,
        materialId,
        title: file.title,
        fileName: file.fileName,
        action: forceDownload ? "download" : "open",
      });
    }

    return new NextResponse(new Uint8Array(file.fileData), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.fileSize),
        "Content-Disposition": `${dispositionType}; filename="${safeAsciiName}"; filename*=UTF-8''${encodedName}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal membuka file materi.";
    const status = message.includes("tidak terdaftar") ? 403 : 500;
    return NextResponse.json({ success: false, message }, { status });
  }
}
