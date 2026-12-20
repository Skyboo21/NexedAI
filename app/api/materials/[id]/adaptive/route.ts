// app/api/materials/[id]/adaptive/route.ts
import { type NextRequest, NextResponse } from "next/server";
import { generateAiModuleAnalysis } from "@/lib/aiModuleServer";
import { extractTextAndPagesFromPdf } from "@/lib/ragEngine";
import { getSessionUser } from "@/lib/server/authHelper";
import { getClassroomMaterialFile } from "@/lib/server/monitoringDb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function sanitizeExtractedAcademicNoise(text: string): string {
  return text
    .replace(/\[\s*[xX ]?\s*\]/g, " ")
    .replace(
      /\b(UNS\s*Madiun|Universitas\s+Sebelas\s+Maret|Sekolah\s+Vokasi\s*UNS|SV\s*UNS|PSDKU\s*(UNS|Madiun)?|Kampus\s+Madiun|D3\s+Teknik\s+Informatika|Tugas\s+di\s*upload\s+di\s+Spada)\b/gi,
      " ",
    )
    .replace(/\b(Halaman|Page)\s+\d+(\s*(of|dari)\s*\d+)?\b/gi, " ")
    .replace(/[•·]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

async function extractReadableText(
  fileName: string,
  mimeType: string,
  buffer: Buffer,
): Promise<string> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf") || mimeType === "application/pdf") {
    try {
      const pdfResult = await extractTextAndPagesFromPdf(buffer);
      if (pdfResult.text && pdfResult.text.trim().length > 20) {
        return sanitizeExtractedAcademicNoise(pdfResult.text);
      }
    } catch {
      // fall through
    }
  }

  if (
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    lower.endsWith(".csv") ||
    mimeType.startsWith("text/")
  ) {
    return sanitizeExtractedAcademicNoise(buffer.toString("utf-8"));
  }

  if (lower.endsWith(".docx") || lower.endsWith(".pptx")) {
    // Lightweight printable XML text extraction without extra native deps
    const raw = buffer.toString("utf-8");
    const stripped = raw
      .replace(/<[^>]+>/g, " ")
      .replace(/[^\x20-\x7E\u00C0-\u024F\n]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (stripped.length > 80) {
      return sanitizeExtractedAcademicNoise(stripped.slice(0, 12000));
    }
  }

  return "";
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

    const file = await getClassroomMaterialFile({
      materialId,
      userId: user.id,
      userRole: user.role,
    });

    if (!file) {
      return NextResponse.json(
        { success: false, message: "Materi kelas tidak ditemukan." },
        { status: 404 },
      );
    }

    const extracted = await extractReadableText(file.fileName, file.mimeType, file.fileData);
    const analysisInput =
      extracted.length >= 40
        ? extracted.slice(0, 14000)
        : `Materi kelas berjudul "${file.title}" (file: ${file.fileName}). Susun ringkasan konsep utama, tahapan belajar adaptif, dan pertanyaan evaluasi yang relevan untuk topik ini.`;

    const rawAnalysis = await generateAiModuleAnalysis(analysisInput, file.fileName, file.title);

    // Final safety scrub on generated summary & filter out administrative stage lines like "upload di Spada"
    const cleanedSummary =
      rawAnalysis.summary && typeof rawAnalysis.summary === "object"
        ? {
            ...rawAnalysis.summary,
            overview:
              typeof rawAnalysis.summary.overview === "string"
                ? sanitizeExtractedAcademicNoise(rawAnalysis.summary.overview)
                : rawAnalysis.summary.overview,
            keyTakeaways: Array.isArray(rawAnalysis.summary.keyTakeaways)
              ? rawAnalysis.summary.keyTakeaways.map((t) => sanitizeExtractedAcademicNoise(t))
              : rawAnalysis.summary.keyTakeaways,
            keyPoints: Array.isArray(rawAnalysis.summary.keyPoints)
              ? rawAnalysis.summary.keyPoints.map((t) =>
                  typeof t === "string"
                    ? sanitizeExtractedAcademicNoise(t)
                    : {
                        ...t,
                        term: sanitizeExtractedAcademicNoise(t.term),
                        definition: sanitizeExtractedAcademicNoise(t.definition),
                      },
                )
              : rawAnalysis.summary.keyPoints,
          }
        : rawAnalysis.summary;

    const rawStages = Array.isArray(rawAnalysis.learningStages) ? rawAnalysis.learningStages : [];
    const cleanedStages = rawStages.filter((stage) => {
      const titleLower = String(stage?.title || "").toLowerCase();
      return !titleLower.includes("upload di spada") && !titleLower.includes("uns madiun");
    });

    const analysis = {
      ...rawAnalysis,
      summary: cleanedSummary,
      ...(rawStages.length > 0 ? { learningStages: cleanedStages } : {}),
    };

    return NextResponse.json({
      success: true,
      data: {
        materialId,
        classroomId: file.classroomId,
        moduleKey: `material-${materialId}`,
        title: file.title,
        fileName: file.fileName,
        mimeType: file.mimeType,
        fileSize: file.fileSize,
        hasExtractedText: extracted.length >= 40,
        contentSample: extracted.slice(0, 2500),
        analysis,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyiapkan mode belajar adaptif.";
    const status = message.includes("tidak terdaftar") ? 403 : 500;
    return NextResponse.json({ success: false, message }, { status });
  }
}
