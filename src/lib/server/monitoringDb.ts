// src/lib/server/monitoringDb.ts
import fs from "node:fs";
import path from "node:path";
import type {
  StudentActivityLogItem,
  StudentInterventionRecord,
  StudentLogDetail,
} from "../studentLogData";
import { isDatabaseConfigured, isDatabaseReachable, markDatabaseUnreachable, prisma } from "./db";

export interface ClassroomModuleItem {
  id: string;
  classroomId: string;
  moduleKey: string;
  moduleTitle: string;
  createdAt: string;
}

export interface ClassroomMaterialItem {
  id: string;
  classroomId: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

export interface ClassroomSummary {
  id: string;
  name: string;
  code: string;
  description: string | null;
  dosenId: string;
  dosenName?: string;
  studentCount: number;
  moduleCount: number;
  modules: ClassroomModuleItem[];
  materials?: ClassroomMaterialItem[];
  createdAt: string;
}

export interface MonitoredStudentRow {
  id: string;
  name: string;
  nim: string;
  email: string;
  classroomId: string;
  classroomName: string;
  currentStageNumber: number;
  currentStageTitle: string;
  progressPercent: number;
  lastQuizScore: number;
  status: "Tuntas" | "Sedang Belajar" | "Tertinggal";
  riskLevel: "Tinggi" | "Sedang" | "Rendah";
  riskReason: string | null;
  recommendedAction: string;
  interventionStatus: "Belum Ditangani" | "Dalam Penanganan" | "Selesai Ditinjau";
  lastActive: string;
  lastActiveIso: string | null;
  detail: StudentLogDetail;
}

export interface DosenMonitoringResponse {
  classrooms: ClassroomSummary[];
  selectedClassroomId: string | null;
  students: MonitoredStudentRow[];
  stats: {
    totalStudents: number;
    averageScore: number;
    atRiskCount: number;
    completionRate: number;
  };
  source: "database" | "fallback";
}

export interface InterventionItem {
  id: string;
  classroomId: string | null;
  classroomName?: string;
  studentId: string;
  studentName: string;
  dosenId: string;
  dosenName: string;
  moduleKey: string | null;
  type: "Catatan Dosen" | "Penugasan Remedial" | "Jadwal Asistensi Lab";
  message: string;
  status: "Belum Ditangani" | "Dalam Penanganan" | "Selesai Ditinjau";
  createdAt: string;
}

// Dynamic Prisma delegates so code compiles cleanly even before `prisma generate` is re-run
interface DynamicDelegate {
  findMany: (args?: unknown) => Promise<Array<Record<string, unknown>>>;
  findUnique: (args?: unknown) => Promise<Record<string, unknown> | null>;
  findFirst: (args?: unknown) => Promise<Record<string, unknown> | null>;
  create: (args?: unknown) => Promise<Record<string, unknown>>;
  update: (args?: unknown) => Promise<Record<string, unknown>>;
  deleteMany: (args?: unknown) => Promise<Record<string, unknown>>;
  upsert?: (args?: unknown) => Promise<Record<string, unknown>>;
}

function getDelegate(name: string): DynamicDelegate | null {
  const client = prisma as unknown as Record<string, DynamicDelegate | undefined>;
  const delegate = client[name];
  return delegate && typeof delegate.findMany === "function" ? delegate : null;
}

// Persistent fallback store (globalThis + local JSON file in .next/) when DB is offline / unmigrated
interface MonitoringFallbackStore {
  classrooms: Array<{
    id: string;
    name: string;
    code: string;
    description: string | null;
    dosenId: string;
    dosenName: string;
    createdAt: string;
  }>;
  enrollments: Array<{
    id: string;
    classroomId: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    nim: string;
    joinedAt: string;
  }>;
  modules: Array<ClassroomModuleItem>;
  interventions: Array<InterventionItem>;
  assignments: Array<ClassroomAssignmentItem>;
  submissions: Array<AssignmentSubmissionItem>;
}

const FALLBACK_STORE_PATH = path.join(process.cwd(), ".next", "nexed-monitoring-store.json");

const globalForMonitoring = globalThis as unknown as {
  __nexedMonitoringStore?: MonitoringFallbackStore;
};

function readFallbackStore(): MonitoringFallbackStore {
  if (globalForMonitoring.__nexedMonitoringStore) {
    return globalForMonitoring.__nexedMonitoringStore;
  }
  const empty: MonitoringFallbackStore = {
    classrooms: [],
    enrollments: [],
    modules: [],
    interventions: [],
    assignments: [],
    submissions: [],
  };
  try {
    if (fs.existsSync(FALLBACK_STORE_PATH)) {
      const raw = fs.readFileSync(FALLBACK_STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as Partial<MonitoringFallbackStore>;
      const hydrated: MonitoringFallbackStore = {
        classrooms: Array.isArray(parsed.classrooms) ? parsed.classrooms : [],
        enrollments: Array.isArray(parsed.enrollments) ? parsed.enrollments : [],
        modules: Array.isArray(parsed.modules) ? parsed.modules : [],
        interventions: Array.isArray(parsed.interventions) ? parsed.interventions : [],
        assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
        submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      };
      globalForMonitoring.__nexedMonitoringStore = hydrated;
      return hydrated;
    }
  } catch {
    // ignore file read errors
  }
  globalForMonitoring.__nexedMonitoringStore = empty;
  return empty;
}

function saveFallbackStore(): void {
  const store = readFallbackStore();
  try {
    fs.mkdirSync(path.dirname(FALLBACK_STORE_PATH), { recursive: true });
    fs.writeFileSync(FALLBACK_STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
  } catch {
    // ignore file write errors in read-only environments
  }
}

const memoryStore = new Proxy({} as MonitoringFallbackStore, {
  get(_target, prop: keyof MonitoringFallbackStore) {
    return readFallbackStore()[prop];
  },
});

function generateClassCode(name: string): string {
  const prefix = name
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(2, "X");
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${suffix}`;
}

function formatRelativeTime(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return "Belum ada aktivitas";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "Belum ada aktivitas";

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} hari lalu`;
}

export async function createClassroom(input: {
  dosenId: string;
  dosenName: string;
  name: string;
  description?: string;
}): Promise<ClassroomSummary> {
  const code = generateClassCode(input.name);
  const classroomDelegate = getDelegate("classroom");

  if (isDatabaseReachable() && classroomDelegate) {
    try {
      const created = await classroomDelegate.create({
        data: {
          name: input.name.trim(),
          code,
          description: input.description?.trim() || null,
          dosenId: input.dosenId,
        },
      });
      return {
        id: String(created.id),
        name: String(created.name),
        code: String(created.code),
        description: created.description ? String(created.description) : null,
        dosenId: String(created.dosenId),
        dosenName: input.dosenName,
        studentCount: 0,
        moduleCount: 0,
        modules: [],
        createdAt: new Date(String(created.createdAt || Date.now())).toISOString(),
      };
    } catch (err) {
      markDatabaseUnreachable(err);
      // Fallback to memory store if migration hasn't been pushed yet
    }
  }

  const fallback: ClassroomSummary = {
    id: `cls-${Date.now()}`,
    name: input.name.trim(),
    code,
    description: input.description?.trim() || null,
    dosenId: input.dosenId,
    dosenName: input.dosenName,
    studentCount: 0,
    moduleCount: 0,
    modules: [],
    createdAt: new Date().toISOString(),
  };
  memoryStore.classrooms.unshift({
    id: fallback.id,
    name: fallback.name,
    code: fallback.code,
    description: fallback.description,
    dosenId: fallback.dosenId,
    dosenName: input.dosenName,
    createdAt: fallback.createdAt,
  });
  saveFallbackStore();
  return fallback;
}

export async function listDosenClassrooms(dosenId: string): Promise<ClassroomSummary[]> {
  const classroomDelegate = getDelegate("classroom");

  if (isDatabaseReachable() && classroomDelegate) {
    try {
      const rows = await classroomDelegate.findMany({
        where: { dosenId },
        include: {
          enrollments: { select: { id: true } },
          modules: { orderBy: { createdAt: "desc" } },
          materials: {
            select: {
              id: true,
              classroomId: true,
              title: true,
              fileName: true,
              mimeType: true,
              fileSize: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      return rows.map((row) => {
        const enrollments = Array.isArray(row.enrollments) ? row.enrollments : [];
        const modulesRaw = Array.isArray(row.modules)
          ? (row.modules as Array<Record<string, unknown>>)
          : [];
        const materialsRaw = Array.isArray(row.materials)
          ? (row.materials as Array<Record<string, unknown>>)
          : [];
        return {
          id: String(row.id),
          name: String(row.name),
          code: String(row.code),
          description: row.description ? String(row.description) : null,
          dosenId: String(row.dosenId),
          studentCount: enrollments.length,
          moduleCount: modulesRaw.length,
          modules: modulesRaw.map((m) => ({
            id: String(m.id),
            classroomId: String(m.classroomId),
            moduleKey: String(m.moduleKey),
            moduleTitle: String(m.moduleTitle),
            createdAt: new Date(String(m.createdAt || Date.now())).toISOString(),
          })),
          materials: materialsRaw.map((mat) => ({
            id: String(mat.id),
            classroomId: String(mat.classroomId),
            title: String(mat.title),
            fileName: String(mat.fileName),
            mimeType: String(mat.mimeType),
            fileSize: Number(mat.fileSize || 0),
            createdAt: new Date(String(mat.createdAt || Date.now())).toISOString(),
          })),
          createdAt: new Date(String(row.createdAt || Date.now())).toISOString(),
        };
      });
    } catch (err) {
      console.error("[monitoringDb.listDosenClassrooms]", err);
      markDatabaseUnreachable(err);
      // Fallback below
    }
  }

  return memoryStore.classrooms
    .filter((c) => c.dosenId === dosenId)
    .map((c) => {
      const mods = memoryStore.modules.filter((m) => m.classroomId === c.id);
      const enrolls = memoryStore.enrollments.filter((e) => e.classroomId === c.id);
      const mats = readLocalMaterialsForClassroom(c.id);
      return {
        id: c.id,
        name: c.name,
        code: c.code,
        description: c.description,
        dosenId: c.dosenId,
        dosenName: c.dosenName,
        studentCount: enrolls.length,
        moduleCount: mods.length,
        modules: mods,
        materials: mats,
        createdAt: c.createdAt,
      };
    });
}

export async function addModuleToClassroom(input: {
  classroomId: string;
  dosenId: string;
  moduleKey: string;
  moduleTitle: string;
}): Promise<ClassroomModuleItem> {
  const classroomDelegate = getDelegate("classroom");
  const moduleDelegate = getDelegate("classroomModule");

  if (isDatabaseReachable() && classroomDelegate && moduleDelegate) {
    try {
      const cls = await classroomDelegate.findUnique({ where: { id: input.classroomId } });
      if (!cls || String(cls.dosenId) !== input.dosenId) {
        throw new Error("Kelas tidak ditemukan atau bukan milik Anda.");
      }

      const existing = await moduleDelegate.findFirst({
        where: { classroomId: input.classroomId, moduleKey: input.moduleKey },
      });

      if (existing) {
        return {
          id: String(existing.id),
          classroomId: String(existing.classroomId),
          moduleKey: String(existing.moduleKey),
          moduleTitle: String(existing.moduleTitle),
          createdAt: new Date(String(existing.createdAt || Date.now())).toISOString(),
        };
      }

      const created = await moduleDelegate.create({
        data: {
          classroomId: input.classroomId,
          moduleKey: input.moduleKey.trim(),
          moduleTitle: input.moduleTitle.trim(),
        },
      });
      return {
        id: String(created.id),
        classroomId: String(created.classroomId),
        moduleKey: String(created.moduleKey),
        moduleTitle: String(created.moduleTitle),
        createdAt: new Date(String(created.createdAt || Date.now())).toISOString(),
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("bukan milik Anda")) {
        throw err;
      }
      // Fallback to memory store
    }
  }

  const item: ClassroomModuleItem = {
    id: `cmod-${Date.now()}`,
    classroomId: input.classroomId,
    moduleKey: input.moduleKey.trim(),
    moduleTitle: input.moduleTitle.trim(),
    createdAt: new Date().toISOString(),
  };
  const exists = memoryStore.modules.find(
    (m) => m.classroomId === item.classroomId && m.moduleKey === item.moduleKey,
  );
  if (!exists) {
    memoryStore.modules.unshift(item);
    saveFallbackStore();
  }
  return exists || item;
}

export async function removeModuleFromClassroom(input: {
  classroomId: string;
  dosenId: string;
  moduleKey: string;
}): Promise<void> {
  const classroomDelegate = getDelegate("classroom");
  const moduleDelegate = getDelegate("classroomModule");

  if (isDatabaseReachable() && classroomDelegate && moduleDelegate) {
    try {
      const cls = await classroomDelegate.findUnique({ where: { id: input.classroomId } });
      if (!cls || String(cls.dosenId) !== input.dosenId) {
        throw new Error("Kelas tidak ditemukan atau bukan milik Anda.");
      }
      await moduleDelegate.deleteMany({
        where: { classroomId: input.classroomId, moduleKey: input.moduleKey },
      });
      return;
    } catch (err) {
      if (err instanceof Error && err.message.includes("bukan milik Anda")) {
        throw err;
      }
    }
  }

  const idx = memoryStore.modules.findIndex(
    (m) => m.classroomId === input.classroomId && m.moduleKey === input.moduleKey,
  );
  if (idx >= 0) {
    memoryStore.modules.splice(idx, 1);
    saveFallbackStore();
  }
}

export async function joinClassroomByCode(input: {
  studentId: string;
  studentName: string;
  studentEmail: string;
  nim?: string;
  code: string;
}): Promise<{ classroom: ClassroomSummary; alreadyJoined: boolean }> {
  const normalizedCode = input.code.trim().toUpperCase();
  const classroomDelegate = getDelegate("classroom");
  const enrollmentDelegate = getDelegate("classroomEnrollment");

  if (isDatabaseReachable() && classroomDelegate && enrollmentDelegate) {
    try {
      const cls = await classroomDelegate.findUnique({
        where: { code: normalizedCode },
        include: {
          dosen: { select: { name: true } },
          modules: { orderBy: { createdAt: "desc" } },
          enrollments: { select: { id: true } },
        },
      });
      if (!cls) {
        throw new Error("Kode kelas tidak ditemukan. Periksa kembali kode dari dosen Anda.");
      }

      const existing = await enrollmentDelegate.findFirst({
        where: { classroomId: String(cls.id), studentId: input.studentId },
      });

      if (!existing) {
        await enrollmentDelegate.create({
          data: { classroomId: String(cls.id), studentId: input.studentId },
        });
      }

      const modulesRaw = Array.isArray(cls.modules)
        ? (cls.modules as Array<Record<string, unknown>>)
        : [];
      const enrollments = Array.isArray(cls.enrollments) ? cls.enrollments : [];
      const dosenObj = cls.dosen as Record<string, unknown> | undefined;

      return {
        alreadyJoined: Boolean(existing),
        classroom: {
          id: String(cls.id),
          name: String(cls.name),
          code: String(cls.code),
          description: cls.description ? String(cls.description) : null,
          dosenId: String(cls.dosenId),
          dosenName: dosenObj?.name ? String(dosenObj.name) : "Dosen Pengampu",
          studentCount: existing ? enrollments.length : enrollments.length + 1,
          moduleCount: modulesRaw.length,
          modules: modulesRaw.map((m) => ({
            id: String(m.id),
            classroomId: String(m.classroomId),
            moduleKey: String(m.moduleKey),
            moduleTitle: String(m.moduleTitle),
            createdAt: new Date(String(m.createdAt || Date.now())).toISOString(),
          })),
          createdAt: new Date(String(cls.createdAt || Date.now())).toISOString(),
        },
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("tidak ditemukan")) {
        throw err;
      }
    }
  }

  const memCls = memoryStore.classrooms.find((c) => c.code === normalizedCode);
  if (!memCls) {
    throw new Error("Kode kelas tidak ditemukan. Periksa kembali kode dari dosen Anda.");
  }

  const existingMem = memoryStore.enrollments.find(
    (e) => e.classroomId === memCls.id && e.studentId === input.studentId,
  );
  if (!existingMem) {
    memoryStore.enrollments.push({
      id: `enr-${Date.now()}`,
      classroomId: memCls.id,
      studentId: input.studentId,
      studentName: input.studentName,
      studentEmail: input.studentEmail,
      nim: input.nim || "-",
      joinedAt: new Date().toISOString(),
    });
    saveFallbackStore();
  }
  const mods = memoryStore.modules.filter((m) => m.classroomId === memCls.id);
  const enrolls = memoryStore.enrollments.filter((e) => e.classroomId === memCls.id);
  return {
    alreadyJoined: Boolean(existingMem),
    classroom: {
      id: memCls.id,
      name: memCls.name,
      code: memCls.code,
      description: memCls.description,
      dosenId: memCls.dosenId,
      dosenName: memCls.dosenName,
      studentCount: enrolls.length,
      moduleCount: mods.length,
      modules: mods,
      createdAt: memCls.createdAt,
    },
  };
}

export async function leaveClassroom(input: {
  studentId: string;
  classroomId: string;
}): Promise<void> {
  const enrollmentDelegate = getDelegate("classroomEnrollment");
  if (isDatabaseReachable() && enrollmentDelegate) {
    try {
      await enrollmentDelegate.deleteMany({
        where: { classroomId: input.classroomId, studentId: input.studentId },
      });
      return;
    } catch {
      // fallback
    }
  }
  const idx = memoryStore.enrollments.findIndex(
    (e) => e.classroomId === input.classroomId && e.studentId === input.studentId,
  );
  if (idx >= 0) {
    memoryStore.enrollments.splice(idx, 1);
    saveFallbackStore();
  }
}

export async function listStudentClassrooms(studentId: string): Promise<ClassroomSummary[]> {
  const enrollmentDelegate = getDelegate("classroomEnrollment");

  if (isDatabaseReachable() && enrollmentDelegate) {
    try {
      const rows = await enrollmentDelegate.findMany({
        where: { studentId },
        include: {
          classroom: {
            include: {
              dosen: { select: { name: true } },
              modules: { orderBy: { createdAt: "desc" } },
              materials: {
                select: {
                  id: true,
                  classroomId: true,
                  title: true,
                  fileName: true,
                  mimeType: true,
                  fileSize: true,
                  createdAt: true,
                },
                orderBy: { createdAt: "desc" },
              },
              enrollments: { select: { id: true } },
            },
          },
        },
        orderBy: { joinedAt: "desc" },
      });

      return rows
        .map((row) => row.classroom as Record<string, unknown> | undefined)
        .filter((cls): cls is Record<string, unknown> => Boolean(cls))
        .map((cls) => {
          const dosenObj = cls.dosen as Record<string, unknown> | undefined;
          const modulesRaw = Array.isArray(cls.modules)
            ? (cls.modules as Array<Record<string, unknown>>)
            : [];
          const materialsRaw = Array.isArray(cls.materials)
            ? (cls.materials as Array<Record<string, unknown>>)
            : [];
          const enrollments = Array.isArray(cls.enrollments) ? cls.enrollments : [];
          return {
            id: String(cls.id),
            name: String(cls.name),
            code: String(cls.code),
            description: cls.description ? String(cls.description) : null,
            dosenId: String(cls.dosenId),
            dosenName: dosenObj?.name ? String(dosenObj.name) : "Dosen Pengampu",
            studentCount: enrollments.length,
            moduleCount: modulesRaw.length,
            modules: modulesRaw.map((m) => ({
              id: String(m.id),
              classroomId: String(m.classroomId),
              moduleKey: String(m.moduleKey),
              moduleTitle: String(m.moduleTitle),
              createdAt: new Date(String(m.createdAt || Date.now())).toISOString(),
            })),
            materials: materialsRaw.map((mat) => ({
              id: String(mat.id),
              classroomId: String(mat.classroomId),
              title: String(mat.title),
              fileName: String(mat.fileName),
              mimeType: String(mat.mimeType),
              fileSize: Number(mat.fileSize || 0),
              createdAt: new Date(String(mat.createdAt || Date.now())).toISOString(),
            })),
            createdAt: new Date(String(cls.createdAt || Date.now())).toISOString(),
          };
        });
    } catch (err) {
      console.error("[monitoringDb.listStudentClassrooms]", err);
      markDatabaseUnreachable(err);
      // fallback
    }
  }

  return memoryStore.enrollments
    .filter((e) => e.studentId === studentId)
    .map((e): ClassroomSummary | null => {
      const cls = memoryStore.classrooms.find((c) => c.id === e.classroomId);
      if (!cls) return null;
      const mods = memoryStore.modules.filter((m) => m.classroomId === cls.id);
      const enrolls = memoryStore.enrollments.filter((en) => en.classroomId === cls.id);
      const mats = readLocalMaterialsForClassroom(cls.id);
      return {
        id: cls.id,
        name: cls.name,
        code: cls.code,
        description: cls.description,
        dosenId: cls.dosenId,
        dosenName: cls.dosenName,
        studentCount: enrolls.length,
        moduleCount: mods.length,
        modules: mods,
        materials: mats,
        createdAt: cls.createdAt,
      };
    })
    .filter((item): item is ClassroomSummary => Boolean(item));
}

export async function createIntervention(input: {
  classroomId?: string | null;
  studentId: string;
  studentName?: string;
  dosenId: string;
  dosenName: string;
  moduleKey?: string | null;
  type: "Catatan Dosen" | "Penugasan Remedial" | "Jadwal Asistensi Lab";
  message: string;
}): Promise<InterventionItem> {
  const delegate = getDelegate("studentIntervention");

  if (isDatabaseReachable() && delegate) {
    try {
      const created = await delegate.create({
        data: {
          classroomId: input.classroomId || null,
          studentId: input.studentId,
          dosenId: input.dosenId,
          moduleKey: input.moduleKey || null,
          type: input.type,
          message: input.message.trim(),
          status: "Belum Ditangani",
        },
        include: {
          student: { select: { name: true } },
          dosen: { select: { name: true } },
          classroom: { select: { name: true } },
        },
      });
      const sObj = created.student as Record<string, unknown> | undefined;
      const dObj = created.dosen as Record<string, unknown> | undefined;
      const cObj = created.classroom as Record<string, unknown> | undefined;
      return {
        id: String(created.id),
        classroomId: created.classroomId ? String(created.classroomId) : null,
        classroomName: cObj?.name ? String(cObj.name) : undefined,
        studentId: String(created.studentId),
        studentName: sObj?.name ? String(sObj.name) : input.studentName || "Mahasiswa",
        dosenId: String(created.dosenId),
        dosenName: dObj?.name ? String(dObj.name) : input.dosenName,
        moduleKey: created.moduleKey ? String(created.moduleKey) : null,
        type: input.type,
        message: String(created.message),
        status: "Belum Ditangani",
        createdAt: new Date(String(created.createdAt || Date.now())).toISOString(),
      };
    } catch {
      // fallback
    }
  }

  const fallback: InterventionItem = {
    id: `inv-${Date.now()}`,
    classroomId: input.classroomId || null,
    studentId: input.studentId,
    studentName: input.studentName || "Mahasiswa",
    dosenId: input.dosenId,
    dosenName: input.dosenName,
    moduleKey: input.moduleKey || null,
    type: input.type,
    message: input.message.trim(),
    status: "Belum Ditangani",
    createdAt: new Date().toISOString(),
  };
  memoryStore.interventions.unshift(fallback);
  saveFallbackStore();
  return fallback;
}

export async function listInterventionsForUser(input: {
  userId: string;
  role: string;
  studentId?: string;
}): Promise<InterventionItem[]> {
  const delegate = getDelegate("studentIntervention");

  if (isDatabaseReachable() && delegate) {
    try {
      const whereClause =
        input.role === "dosen" || input.role === "admin"
          ? input.studentId
            ? { studentId: input.studentId }
            : { dosenId: input.userId }
          : { studentId: input.userId };

      const rows = await delegate.findMany({
        where: whereClause,
        include: {
          student: { select: { name: true } },
          dosen: { select: { name: true } },
          classroom: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      });

      return rows.map((row) => {
        const sObj = row.student as Record<string, unknown> | undefined;
        const dObj = row.dosen as Record<string, unknown> | undefined;
        const cObj = row.classroom as Record<string, unknown> | undefined;
        return {
          id: String(row.id),
          classroomId: row.classroomId ? String(row.classroomId) : null,
          classroomName: cObj?.name ? String(cObj.name) : undefined,
          studentId: String(row.studentId),
          studentName: sObj?.name ? String(sObj.name) : "Mahasiswa",
          dosenId: String(row.dosenId),
          dosenName: dObj?.name ? String(dObj.name) : "Dosen Pengampu",
          moduleKey: row.moduleKey ? String(row.moduleKey) : null,
          type: String(row.type) as InterventionItem["type"],
          message: String(row.message),
          status: String(row.status) as InterventionItem["status"],
          createdAt: new Date(String(row.createdAt || Date.now())).toISOString(),
        };
      });
    } catch {
      // fallback
    }
  }

  return memoryStore.interventions.filter((i) =>
    input.role === "dosen" || input.role === "admin"
      ? input.studentId
        ? i.studentId === input.studentId
        : i.dosenId === input.userId
      : i.studentId === input.userId,
  );
}

export async function updateInterventionStatus(input: {
  id: string;
  status: "Belum Ditangani" | "Dalam Penanganan" | "Selesai Ditinjau";
}): Promise<boolean> {
  const delegate = getDelegate("studentIntervention");
  if (isDatabaseReachable() && delegate) {
    try {
      await delegate.update({
        where: { id: input.id },
        data: { status: input.status },
      });
      return true;
    } catch {
      // fallback
    }
  }
  const found = memoryStore.interventions.find((i) => i.id === input.id);
  if (found) {
    found.status = input.status;
    saveFallbackStore();
    return true;
  }
  return false;
}

export async function getDosenMonitoringData(input: {
  dosenId: string;
  classroomId?: string | null;
}): Promise<DosenMonitoringResponse> {
  const classrooms = await listDosenClassrooms(input.dosenId);
  const selectedClassroom =
    (input.classroomId ? classrooms.find((c) => c.id === input.classroomId) : classrooms[0]) ||
    null;

  if (!selectedClassroom) {
    return {
      classrooms,
      selectedClassroomId: null,
      students: [],
      stats: { totalStudents: 0, averageScore: 0, atRiskCount: 0, completionRate: 0 },
      source: isDatabaseConfigured() ? "database" : "fallback",
    };
  }

  const allowedModuleKeys = new Set(selectedClassroom.modules.map((m) => m.moduleKey));
  const enrollmentDelegate = getDelegate("classroomEnrollment");
  const progressDelegate = getDelegate("userLearningProgress");
  const interventionDelegate = getDelegate("studentIntervention");

  const monitoredRows: MonitoredStudentRow[] = [];

  if (isDatabaseReachable() && enrollmentDelegate) {
    try {
      const enrollments = await enrollmentDelegate.findMany({
        where: { classroomId: selectedClassroom.id },
        include: {
          student: {
            select: {
              id: true,
              name: true,
              email: true,
              nimOrNip: true,
              prodi: true,
              semester: true,
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      });

      for (const enr of enrollments) {
        const student = enr.student as Record<string, unknown> | undefined;
        if (!student) continue;
        const studentId = String(student.id);
        const studentName = String(student.name || "Mahasiswa");
        const studentEmail = String(student.email || "");
        const nim = String(student.nimOrNip || "-");

        // Strictly scope progress to this classroom and its assigned modules/materials
        let progressList: Array<Record<string, unknown>> = [];
        if (progressDelegate) {
          const orConditions: Array<Record<string, unknown>> = [
            { classroomId: selectedClassroom.id },
          ];
          if (allowedModuleKeys.size > 0) {
            orConditions.push({ moduleKey: { in: Array.from(allowedModuleKeys) } });
          }
          progressList = await progressDelegate
            .findMany({
              where: {
                userId: studentId,
                OR: orConditions,
              },
              orderBy: { updatedAt: "desc" },
            })
            .catch(() => []);
        }

        // Strictly scope activities to this classroom or its modules (never leak personal study!)
        const rawActivities = await prisma.learningActivity
          .findMany({
            where: { userId: studentId },
            orderBy: { createdAt: "desc" },
            take: 60,
          })
          .catch(() => []);

        const classActivities = rawActivities.filter((act) => {
          const actClassroomId = (act as unknown as { classroomId?: string | null }).classroomId;
          if (actClassroomId === selectedClassroom.id) return true;
          if (act.metadata) {
            try {
              const meta = JSON.parse(act.metadata) as Record<string, unknown>;
              const modKey = String(meta.moduleKey || meta.moduleId || "");
              if (modKey && allowedModuleKeys.has(modKey)) return true;
            } catch {
              // ignore malformed metadata
            }
          }
          return false;
        });

        const quizActivities = classActivities.filter(
          (a) => a.type === "quiz_completed" && a.score !== null,
        );
        const latestQuizScore =
          quizActivities.length > 0 ? Math.round(Number(quizActivities[0]?.score || 0)) : 0;
        const avgQuizScore =
          quizActivities.length > 0
            ? Math.round(
                quizActivities.reduce((acc, q) => acc + Number(q.score || 0), 0) /
                  quizActivities.length,
              )
            : 0;
        const failedQuizCount = quizActivities.filter((q) => Number(q.score || 0) < 70).length;

        // Calculate average progress across assigned class modules AND uploaded file materials
        const assignedItemsCount =
          selectedClassroom.modules.length + (selectedClassroom.materials?.length || 0);
        const totalMods = Math.max(assignedItemsCount, progressList.length, 1);
        const sumProgress = progressList.reduce(
          (acc, p) => acc + Number(p.progressPercent || 0),
          0,
        );
        const progressPercent = Math.min(100, Math.round(sumProgress / totalMods));

        const latestProgress = progressList[0];
        const completedStages = Array.isArray(latestProgress?.completedStageIds)
          ? latestProgress.completedStageIds
          : [];
        const currentStageNumber = Math.min(
          4,
          Math.max(1, completedStages.length + (progressPercent === 100 ? 0 : 1)),
        );
        const firstMod = selectedClassroom.modules[0];
        const currentStageTitle = latestProgress?.moduleTitle
          ? `${String(latestProgress.moduleTitle)} (Tahap ${currentStageNumber})`
          : firstMod?.moduleTitle || "Belum Memulai Modul Kelas";

        const latestActivityDate =
          classActivities[0]?.createdAt ||
          (latestProgress?.updatedAt ? new Date(String(latestProgress.updatedAt)) : null);
        const daysSinceActive = latestActivityDate
          ? Math.floor(
              (Date.now() - new Date(latestActivityDate).getTime()) / (1000 * 60 * 60 * 24),
            )
          : 999;

        // Objective Early Warning evaluation
        let status: MonitoredStudentRow["status"] = "Sedang Belajar";
        let riskLevel: MonitoredStudentRow["riskLevel"] = "Rendah";
        let riskReason: string | null = null;
        let recommendedAction = "Pantau progres berkala pada modul kelas.";

        if (progressPercent >= 100 && (quizActivities.length === 0 || latestQuizScore >= 70)) {
          status = "Tuntas";
          riskLevel = "Rendah";
          recommendedAction = "Sudah tuntas. Dapat diberikan materi pengayaan.";
        } else if (failedQuizCount >= 2 || (quizActivities.length > 0 && latestQuizScore < 70)) {
          status = "Tertinggal";
          riskLevel = "Tinggi";
          riskReason = `Skor kuis ${latestQuizScore}/100 (gagal ${failedQuizCount}x di bawah KKM 70)`;
          recommendedAction = "Berikan penugasan remedial atau jadwal asistensi lab.";
        } else if (
          selectedClassroom.modules.length > 0 &&
          daysSinceActive >= 4 &&
          progressPercent < 100
        ) {
          status = "Tertinggal";
          riskLevel = "Sedang";
          riskReason =
            daysSinceActive >= 900
              ? "Belum memulai modul kelas sama sekali"
              : `Tidak ada aktivitas modul kelas selama ${daysSinceActive} hari`;
          recommendedAction = "Kirim pengingat atau catatan dosen di portal mahasiswa.";
        }

        // Fetch interventions for this student
        let interventions: InterventionItem[] = [];
        if (interventionDelegate) {
          const invRows = await interventionDelegate
            .findMany({
              where: { studentId, classroomId: selectedClassroom.id },
              include: { dosen: { select: { name: true } } },
              orderBy: { createdAt: "desc" },
              take: 10,
            })
            .catch(() => []);
          interventions = invRows.map((r) => {
            const dObj = r.dosen as Record<string, unknown> | undefined;
            return {
              id: String(r.id),
              classroomId: r.classroomId ? String(r.classroomId) : null,
              studentId: String(r.studentId),
              studentName,
              dosenId: String(r.dosenId),
              dosenName: dObj?.name ? String(dObj.name) : "Dosen Pengampu",
              moduleKey: r.moduleKey ? String(r.moduleKey) : null,
              type: String(r.type) as InterventionItem["type"],
              message: String(r.message),
              status: String(r.status) as InterventionItem["status"],
              createdAt: new Date(String(r.createdAt || Date.now())).toISOString(),
            };
          });
        }

        const latestInterventionStatus: MonitoredStudentRow["interventionStatus"] =
          interventions[0]?.status || "Belum Ditangani";

        const mappedLogs: StudentActivityLogItem[] = classActivities.slice(0, 15).map((act) => ({
          id: act.id,
          timestamp: new Date(act.createdAt).toLocaleString("id-ID", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          category:
            act.type === "quiz_completed"
              ? "Kuis"
              : act.type === "ai_tutor_chat"
                ? "AI Chat"
                : "Modul",
          title: act.title,
          score: act.score !== null ? `${Math.round(act.score)} / 100` : "-",
          duration: "-",
          status:
            act.score !== null && act.score < 70
              ? "Gagal"
              : act.type === "ai_tutor_chat"
                ? "Info"
                : "Berhasil",
          logDetail: act.description,
        }));

        const mappedInterventions: StudentInterventionRecord[] = interventions.map((inv) => ({
          id: inv.id,
          date: new Date(inv.createdAt).toLocaleString("id-ID", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          lecturerName: inv.dosenName,
          type: inv.type,
          message: inv.message,
          status: inv.status === "Selesai Ditinjau" ? "Selesai" : "Terkirim",
        }));

        const detail: StudentLogDetail = {
          id: Number.parseInt(studentId.replace(/\D/g, "").slice(0, 6) || "1", 10),
          name: studentName,
          nim,
          email: studentEmail,
          classGroup: selectedClassroom.name,
          topic: currentStageTitle,
          mastery: progressPercent,
          status:
            status === "Tertinggal"
              ? "Berisiko"
              : status === "Sedang Belajar"
                ? "Perlu Perhatian"
                : "Aman",
          riskLevel,
          interventionStatus: latestInterventionStatus,
          riskSummary: riskReason || "Progres belajar pada modul kelas berjalan normal.",
          averageQuizScore: avgQuizScore,
          totalStudyHours: Number((classActivities.length * 0.35).toFixed(1)),
          aiHelpFrequency: classActivities.filter((a) => a.type === "ai_tutor_chat").length,
          aiDiagnosis: {
            rootCause:
              riskReason ||
              "Mahasiswa mengikuti alur modul kelas dengan stabil tanpa hambatan signifikan.",
            cognitiveProfile:
              classActivities.filter((a) => a.type === "ai_tutor_chat").length > 3
                ? "Aktif berdiskusi dan bertanya kepada AI Tutor saat memahami materi."
                : "Pembelajar mandiri melalui materi dan kuis modul.",
            strugglingConcepts:
              failedQuizCount > 0
                ? [currentStageTitle, "Evaluasi Kuis Active Recall"]
                : ["Tidak ada hambatan kritis terdeteksi"],
            recommendedPedagogy: recommendedAction,
            suggestedRemedial:
              status === "Tertinggal"
                ? `Review ulang ${currentStageTitle} & kerjakan kuis evaluasi.`
                : "Lanjutkan ke tahap berikutnya.",
          },
          activityLogs: mappedLogs,
          interventions: mappedInterventions,
        };

        monitoredRows.push({
          id: studentId,
          name: studentName,
          nim,
          email: studentEmail,
          classroomId: selectedClassroom.id,
          classroomName: selectedClassroom.name,
          currentStageNumber,
          currentStageTitle,
          progressPercent,
          lastQuizScore: latestQuizScore,
          status,
          riskLevel,
          riskReason,
          recommendedAction,
          interventionStatus: latestInterventionStatus,
          lastActive: formatRelativeTime(latestActivityDate),
          lastActiveIso: latestActivityDate ? new Date(latestActivityDate).toISOString() : null,
          detail,
        });
      }

      const totalStudents = monitoredRows.length;
      const averageScore =
        totalStudents > 0
          ? Number(
              (
                monitoredRows.reduce(
                  (acc, s) => acc + (s.lastQuizScore > 0 ? s.lastQuizScore : s.progressPercent),
                  0,
                ) / totalStudents
              ).toFixed(1),
            )
          : 0;
      const atRiskCount = monitoredRows.filter((s) => s.status === "Tertinggal").length;
      const completionRate =
        totalStudents > 0
          ? Number(
              (
                (monitoredRows.filter((s) => s.status === "Tuntas").length / totalStudents) *
                100
              ).toFixed(1),
            )
          : 0;

      return {
        classrooms,
        selectedClassroomId: selectedClassroom.id,
        students: monitoredRows,
        stats: { totalStudents, averageScore, atRiskCount, completionRate },
        source: "database",
      };
    } catch {
      // Fallback to memory store if DB tables aren't pushed yet
    }
  }

  const memEnrollments = memoryStore.enrollments.filter(
    (e) => e.classroomId === selectedClassroom.id,
  );
  const memStudents: MonitoredStudentRow[] = memEnrollments.map((enr) => {
    const invs = memoryStore.interventions.filter(
      (i) => i.studentId === enr.studentId && i.classroomId === selectedClassroom.id,
    );
    return {
      id: enr.studentId,
      name: enr.studentName,
      nim: enr.nim,
      email: enr.studentEmail,
      classroomId: selectedClassroom.id,
      classroomName: selectedClassroom.name,
      currentStageNumber: 1,
      currentStageTitle: selectedClassroom.modules[0]?.moduleTitle || "Belum Memulai Modul Kelas",
      progressPercent: 0,
      lastQuizScore: 0,
      status: "Sedang Belajar",
      riskLevel: "Rendah",
      riskReason: null,
      recommendedAction: "Pantau aktivitas awal mahasiswa di modul kelas.",
      interventionStatus: invs[0]?.status || "Belum Ditangani",
      lastActive: formatRelativeTime(enr.joinedAt),
      lastActiveIso: enr.joinedAt,
      detail: {
        id: 1,
        name: enr.studentName,
        nim: enr.nim,
        email: enr.studentEmail,
        classGroup: selectedClassroom.name,
        topic: selectedClassroom.modules[0]?.moduleTitle || "Modul Kelas",
        mastery: 0,
        status: "Perlu Perhatian",
        riskLevel: "Rendah",
        interventionStatus: invs[0]?.status || "Belum Ditangani",
        riskSummary: "Mahasiswa baru bergabung ke kelas.",
        averageQuizScore: 0,
        totalStudyHours: 0,
        aiHelpFrequency: 0,
        aiDiagnosis: {
          rootCause: "Belum ada aktivitas kuis pada modul kelas.",
          cognitiveProfile: "Baru bergabung.",
          strugglingConcepts: [],
          recommendedPedagogy: "Arahkan mahasiswa membuka modul pertama kelas.",
          suggestedRemedial: "-",
        },
        activityLogs: [],
        interventions: invs.map((inv) => ({
          id: inv.id,
          date: formatRelativeTime(inv.createdAt),
          lecturerName: inv.dosenName,
          type: inv.type,
          message: inv.message,
          status: inv.status === "Selesai Ditinjau" ? "Selesai" : "Terkirim",
        })),
      },
    };
  });

  return {
    classrooms,
    selectedClassroomId: selectedClassroom.id,
    students: memStudents,
    stats: {
      totalStudents: memStudents.length,
      averageScore: 0,
      atRiskCount: 0,
      completionRate: 0,
    },
    source: "fallback",
  };
}

export async function seedDemoClassroomData(input: {
  dosenId: string;
  dosenName: string;
}): Promise<ClassroomSummary> {
  const existing = await listDosenClassrooms(input.dosenId);
  if (existing.length > 0 && existing[0]) {
    return existing[0];
  }

  const created = await createClassroom({
    dosenId: input.dosenId,
    dosenName: input.dosenName,
    name: "Algoritma & Pemrograman (TI-2A)",
    description: "Kelas praktikum pemrograman terstruktur D3 Teknik Informatika SV UNS.",
  });

  await addModuleToClassroom({
    classroomId: created.id,
    dosenId: input.dosenId,
    moduleKey: "pengantar-algoritma",
    moduleTitle: "Pengantar Algoritma & Logika",
  });
  await addModuleToClassroom({
    classroomId: created.id,
    dosenId: input.dosenId,
    moduleKey: "looping-iterasi",
    moduleTitle: "Looping & Iterasi",
  });

  // Auto-enroll demo mahasiswa account if available
  let demoStudentId = "usr_mhs_001";
  let demoStudentName = "Muhammad Hariz Lazuardi";
  let demoStudentEmail = "mahasiswa@nexed.ai";
  let demoNim = "M3124001";

  if (isDatabaseReachable()) {
    try {
      const dbStudent = await prisma.user.findFirst({
        where: { role: "mahasiswa" },
        select: { id: true, name: true, email: true, nimOrNip: true },
      });
      if (dbStudent) {
        demoStudentId = dbStudent.id;
        demoStudentName = dbStudent.name;
        demoStudentEmail = dbStudent.email;
        demoNim = dbStudent.nimOrNip || demoNim;
      }
    } catch (err) {
      markDatabaseUnreachable(err);
    }
  }

  await joinClassroomByCode({
    studentId: demoStudentId,
    studentName: demoStudentName,
    studentEmail: demoStudentEmail,
    nim: demoNim,
    code: created.code,
  });

  const updated = await listDosenClassrooms(input.dosenId);
  return updated[0] || created;
}

const LOCAL_MATERIALS_DIR = path.join(process.cwd(), ".next", "nexed-materials");

function readLocalMaterialsForClassroom(classroomId: string): ClassroomMaterialItem[] {
  try {
    if (!fs.existsSync(LOCAL_MATERIALS_DIR)) return [];
    const files = fs.readdirSync(LOCAL_MATERIALS_DIR).filter((f) => f.endsWith(".json"));
    const items: ClassroomMaterialItem[] = [];
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(LOCAL_MATERIALS_DIR, file), "utf-8");
        const meta = JSON.parse(raw) as ClassroomMaterialItem;
        if (meta && meta.classroomId === classroomId) {
          items.push(meta);
        }
      } catch {
        // skip unreadable meta
      }
    }
    return items.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch {
    return [];
  }
}

export async function uploadClassroomMaterial(input: {
  classroomId: string;
  dosenId: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileData: Buffer;
}): Promise<ClassroomMaterialItem> {
  const classroomDelegate = getDelegate("classroom");
  const materialDelegate = getDelegate("classroomMaterial");

  if (isDatabaseReachable() && classroomDelegate && materialDelegate) {
    try {
      const cls = await classroomDelegate.findUnique({ where: { id: input.classroomId } });
      if (!cls || String(cls.dosenId) !== input.dosenId) {
        throw new Error("Kelas tidak ditemukan atau bukan milik Anda.");
      }

      const created = await materialDelegate.create({
        data: {
          classroomId: input.classroomId,
          dosenId: input.dosenId,
          title: input.title.trim(),
          fileName: input.fileName,
          mimeType: input.mimeType,
          fileSize: input.fileData.length,
          fileData: input.fileData,
        },
        select: {
          id: true,
          classroomId: true,
          title: true,
          fileName: true,
          mimeType: true,
          fileSize: true,
          createdAt: true,
        },
      });

      return {
        id: String(created.id),
        classroomId: String(created.classroomId),
        title: String(created.title),
        fileName: String(created.fileName),
        mimeType: String(created.mimeType),
        fileSize: Number(created.fileSize || input.fileData.length),
        createdAt: new Date(String(created.createdAt || Date.now())).toISOString(),
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("bukan milik Anda")) {
        throw err;
      }
      console.error("[monitoringDb.classroomWrite]", err);
      markDatabaseUnreachable(err);
      if (process.env.VERCEL) {
        const msg = err instanceof Error ? err.message : "Gagal menyimpan data ke database.";
        throw new Error(`Operasi database gagal: ${msg}`);
      }
    }
  } else if (process.env.VERCEL) {
    throw new Error(
      "Database belum terhubung di server produksi. Periksa DATABASE_URL di Environment Variables Vercel.",
    );
  }

  const id = `cmat-${Date.now()}`;
  const meta: ClassroomMaterialItem = {
    id,
    classroomId: input.classroomId,
    title: input.title.trim(),
    fileName: input.fileName,
    mimeType: input.mimeType,
    fileSize: input.fileData.length,
    createdAt: new Date().toISOString(),
  };

  try {
    fs.mkdirSync(LOCAL_MATERIALS_DIR, { recursive: true });
    fs.writeFileSync(path.join(LOCAL_MATERIALS_DIR, `${id}.bin`), input.fileData);
    fs.writeFileSync(path.join(LOCAL_MATERIALS_DIR, `${id}.json`), JSON.stringify(meta), "utf-8");
  } catch {
    // ignore read-only errors
  }

  return meta;
}

export async function removeClassroomMaterial(input: {
  classroomId: string;
  dosenId: string;
  materialId: string;
}): Promise<void> {
  const classroomDelegate = getDelegate("classroom");
  const materialDelegate = getDelegate("classroomMaterial");

  if (isDatabaseReachable() && classroomDelegate && materialDelegate) {
    try {
      const cls = await classroomDelegate.findUnique({ where: { id: input.classroomId } });
      if (!cls || String(cls.dosenId) !== input.dosenId) {
        throw new Error("Kelas tidak ditemukan atau bukan milik Anda.");
      }
      await materialDelegate.deleteMany({
        where: { id: input.materialId, classroomId: input.classroomId },
      });
      return;
    } catch (err) {
      if (err instanceof Error && err.message.includes("bukan milik Anda")) {
        throw err;
      }
      console.error("[monitoringDb.classroomWrite]", err);
      markDatabaseUnreachable(err);
      if (process.env.VERCEL) {
        const msg = err instanceof Error ? err.message : "Gagal menyimpan data ke database.";
        throw new Error(`Operasi database gagal: ${msg}`);
      }
    }
  } else if (process.env.VERCEL) {
    throw new Error(
      "Database belum terhubung di server produksi. Periksa DATABASE_URL di Environment Variables Vercel.",
    );
  }

  try {
    fs.unlinkSync(path.join(LOCAL_MATERIALS_DIR, `${input.materialId}.bin`));
    fs.unlinkSync(path.join(LOCAL_MATERIALS_DIR, `${input.materialId}.json`));
  } catch {
    // ignore
  }
}

export async function getClassroomMaterialFile(input: {
  materialId: string;
  userId: string;
  userRole: string;
}): Promise<{
  classroomId: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileData: Buffer;
} | null> {
  const materialDelegate = getDelegate("classroomMaterial");
  const enrollmentDelegate = getDelegate("classroomEnrollment");

  if (isDatabaseReachable() && materialDelegate) {
    try {
      const row = await materialDelegate.findUnique({
        where: { id: input.materialId },
        include: { classroom: { select: { dosenId: true } } },
      });
      if (!row) return null;

      const classroomId = String(row.classroomId);
      const clsObj = row.classroom as Record<string, unknown> | undefined;
      const isOwner = clsObj && String(clsObj.dosenId) === input.userId;
      const isAdmin = input.userRole === "admin";

      let isEnrolled = false;
      if (!isOwner && !isAdmin && enrollmentDelegate) {
        const enr = await enrollmentDelegate.findFirst({
          where: { classroomId, studentId: input.userId },
        });
        isEnrolled = Boolean(enr);
      }

      if (!isOwner && !isAdmin && !isEnrolled) {
        throw new Error("Anda tidak terdaftar di kelas materi ini.");
      }

      const rawData = row.fileData;
      const buffer = Buffer.isBuffer(rawData)
        ? rawData
        : rawData instanceof Uint8Array
          ? Buffer.from(rawData)
          : Buffer.from(String(rawData || ""), "base64");

      return {
        classroomId,
        title: String(row.title),
        fileName: String(row.fileName),
        mimeType: String(row.mimeType || "application/octet-stream"),
        fileSize: buffer.length,
        fileData: buffer,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("tidak terdaftar")) {
        throw err;
      }
      markDatabaseUnreachable(err);
    }
  }

  try {
    const metaPath = path.join(LOCAL_MATERIALS_DIR, `${input.materialId}.json`);
    const binPath = path.join(LOCAL_MATERIALS_DIR, `${input.materialId}.bin`);
    if (fs.existsSync(metaPath) && fs.existsSync(binPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8")) as ClassroomMaterialItem;
      const fileData = fs.readFileSync(binPath);
      return {
        classroomId: meta.classroomId,
        title: meta.title,
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        fileSize: fileData.length,
        fileData,
      };
    }
  } catch {
    // ignore
  }

  return null;
}

export async function recordMaterialAccess(input: {
  studentId: string;
  classroomId: string;
  materialId: string;
  title: string;
  fileName: string;
  action: "open" | "download";
}): Promise<void> {
  if (!isDatabaseReachable() || input.studentId.startsWith("guest-")) return;

  const moduleKey = `material-${input.materialId}`;
  const progressDelegate = getDelegate("userLearningProgress");

  try {
    if (progressDelegate?.upsert) {
      await progressDelegate.upsert({
        where: { userId_moduleKey: { userId: input.studentId, moduleKey } },
        create: {
          userId: input.studentId,
          classroomId: input.classroomId,
          moduleKey,
          moduleTitle: input.title,
          completedStageIds: [1],
          checkedActions: { accessedAt: new Date().toISOString(), action: input.action },
          progressPercent: 100,
        },
        update: {
          classroomId: input.classroomId,
          moduleTitle: input.title,
          progressPercent: 100,
          checkedActions: { accessedAt: new Date().toISOString(), action: input.action },
        },
      });
    }

    await prisma.learningActivity.create({
      data: {
        userId: input.studentId,
        classroomId: input.classroomId,
        type: "module_step",
        title:
          input.action === "download"
            ? `Mengunduh Materi: ${input.title}`
            : `Membuka Materi: ${input.title}`,
        description: `Mahasiswa ${input.action === "download" ? "mengunduh" : "membuka"} file "${input.fileName}" pada ruang kelas.`,
        xpEarned: 10,
        metadata: JSON.stringify({
          moduleKey,
          materialId: input.materialId,
          classroomId: input.classroomId,
          action: input.action,
        }),
      } as unknown as Parameters<typeof prisma.learningActivity.create>[0]["data"],
    });
  } catch (err) {
    markDatabaseUnreachable(err);
  }
}

export interface AssignmentSubmissionItem {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  studentNim: string;
  content: string;
  status: "Dikumpulkan" | "Dinilai" | "Perlu Revisi";
  feedback: string | null;
  submittedAt: string;
}

export interface ClassroomAssignmentItem {
  id: string;
  classroomId: string;
  dosenId: string;
  title: string;
  description: string;
  dueDate: string | null;
  createdAt: string;
  submissionCount: number;
  mySubmission?: AssignmentSubmissionItem | null;
  submissions?: AssignmentSubmissionItem[];
}

export async function createClassroomAssignment(input: {
  classroomId: string;
  dosenId: string;
  title: string;
  description: string;
  dueDate?: string | null;
}): Promise<ClassroomAssignmentItem> {
  const classroomDelegate = getDelegate("classroom");
  const assignmentDelegate = getDelegate("classroomAssignment");

  const parsedDueDate =
    input.dueDate && !Number.isNaN(Date.parse(input.dueDate)) ? new Date(input.dueDate) : null;

  if (isDatabaseReachable() && classroomDelegate && assignmentDelegate) {
    try {
      const cls = await classroomDelegate.findUnique({ where: { id: input.classroomId } });
      if (!cls || String(cls.dosenId) !== input.dosenId) {
        throw new Error("Kelas tidak ditemukan atau bukan milik Anda.");
      }

      const created = await assignmentDelegate.create({
        data: {
          classroomId: input.classroomId,
          dosenId: input.dosenId,
          title: input.title.trim(),
          description: input.description.trim(),
          dueDate: parsedDueDate,
        },
      });

      return {
        id: String(created.id),
        classroomId: String(created.classroomId),
        dosenId: String(created.dosenId),
        title: String(created.title),
        description: String(created.description),
        dueDate: created.dueDate ? new Date(String(created.dueDate)).toISOString() : null,
        createdAt: new Date(String(created.createdAt || Date.now())).toISOString(),
        submissionCount: 0,
        submissions: [],
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("bukan milik Anda")) {
        throw err;
      }
      console.error("[monitoringDb.classroomWrite]", err);
      markDatabaseUnreachable(err);
      if (process.env.VERCEL) {
        const msg = err instanceof Error ? err.message : "Gagal menyimpan data ke database.";
        throw new Error(`Operasi database gagal: ${msg}`);
      }
    }
  } else if (process.env.VERCEL) {
    throw new Error(
      "Database belum terhubung di server produksi. Periksa DATABASE_URL di Environment Variables Vercel.",
    );
  }

  const fallback: ClassroomAssignmentItem = {
    id: `asg-${Date.now()}`,
    classroomId: input.classroomId,
    dosenId: input.dosenId,
    title: input.title.trim(),
    description: input.description.trim(),
    dueDate: parsedDueDate ? parsedDueDate.toISOString() : null,
    createdAt: new Date().toISOString(),
    submissionCount: 0,
    submissions: [],
  };
  const store = readFallbackStore();
  if (!Array.isArray(store.assignments)) store.assignments = [];
  store.assignments.unshift(fallback);
  saveFallbackStore();
  return fallback;
}

export async function deleteClassroomAssignment(input: {
  assignmentId: string;
  dosenId: string;
}): Promise<void> {
  const assignmentDelegate = getDelegate("classroomAssignment");
  if (isDatabaseReachable() && assignmentDelegate) {
    try {
      await assignmentDelegate.deleteMany({
        where: { id: input.assignmentId, dosenId: input.dosenId },
      });
      return;
    } catch (err) {
      markDatabaseUnreachable(err);
    }
  }

  const store = readFallbackStore();
  if (Array.isArray(store.assignments)) {
    const idx = store.assignments.findIndex(
      (a) => a.id === input.assignmentId && a.dosenId === input.dosenId,
    );
    if (idx >= 0) {
      store.assignments.splice(idx, 1);
      saveFallbackStore();
    }
  }
}

export async function listClassroomAssignments(input: {
  classroomId: string;
  userId: string;
  userRole: string;
}): Promise<ClassroomAssignmentItem[]> {
  const assignmentDelegate = getDelegate("classroomAssignment");
  const isStaff = input.userRole === "dosen" || input.userRole === "admin";

  if (isDatabaseReachable() && assignmentDelegate) {
    try {
      const rows = await assignmentDelegate.findMany({
        where: { classroomId: input.classroomId },
        include: {
          submissions: {
            include: {
              student: { select: { name: true, nimOrNip: true } },
            },
            orderBy: { submittedAt: "desc" },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      return rows.map((row) => {
        const subsRaw = Array.isArray(row.submissions)
          ? (row.submissions as Array<Record<string, unknown>>)
          : [];
        const mappedSubs: AssignmentSubmissionItem[] = subsRaw.map((s) => {
          const studentObj = s.student as Record<string, unknown> | undefined;
          return {
            id: String(s.id),
            assignmentId: String(s.assignmentId),
            studentId: String(s.studentId),
            studentName: studentObj?.name ? String(studentObj.name) : "Mahasiswa",
            studentNim: studentObj?.nimOrNip ? String(studentObj.nimOrNip) : "-",
            content: String(s.content || ""),
            status: String(s.status || "Dikumpulkan") as AssignmentSubmissionItem["status"],
            feedback: s.feedback ? String(s.feedback) : null,
            submittedAt: new Date(String(s.submittedAt || Date.now())).toISOString(),
          };
        });

        const mySub = mappedSubs.find((s) => s.studentId === input.userId) || null;

        return {
          id: String(row.id),
          classroomId: String(row.classroomId),
          dosenId: String(row.dosenId),
          title: String(row.title),
          description: String(row.description),
          dueDate: row.dueDate ? new Date(String(row.dueDate)).toISOString() : null,
          createdAt: new Date(String(row.createdAt || Date.now())).toISOString(),
          submissionCount: mappedSubs.length,
          mySubmission: isStaff ? null : mySub,
          submissions: isStaff ? mappedSubs : undefined,
        };
      });
    } catch (err) {
      markDatabaseUnreachable(err);
    }
  }

  const store = readFallbackStore();
  const assignments = Array.isArray(store.assignments) ? store.assignments : [];
  const submissions = Array.isArray(store.submissions) ? store.submissions : [];

  return assignments
    .filter((a) => a.classroomId === input.classroomId)
    .map((a) => {
      const subs = submissions.filter((s) => s.assignmentId === a.id);
      const mySub = subs.find((s) => s.studentId === input.userId) || null;
      return {
        ...a,
        submissionCount: subs.length,
        mySubmission: isStaff ? null : mySub,
        submissions: isStaff ? subs : undefined,
      };
    });
}

export async function submitClassroomAssignment(input: {
  assignmentId: string;
  studentId: string;
  content: string;
}): Promise<AssignmentSubmissionItem> {
  const assignmentDelegate = getDelegate("classroomAssignment");
  const submissionDelegate = getDelegate("assignmentSubmission");

  if (isDatabaseReachable() && assignmentDelegate && submissionDelegate?.upsert) {
    try {
      const assignment = await assignmentDelegate.findUnique({ where: { id: input.assignmentId } });
      if (!assignment) {
        throw new Error("Tugas tidak ditemukan.");
      }

      const saved = await submissionDelegate.upsert({
        where: {
          assignmentId_studentId: {
            assignmentId: input.assignmentId,
            studentId: input.studentId,
          },
        },
        create: {
          assignmentId: input.assignmentId,
          studentId: input.studentId,
          content: input.content.trim(),
          status: "Dikumpulkan",
        },
        update: {
          content: input.content.trim(),
          status: "Dikumpulkan",
          submittedAt: new Date(),
        },
        include: {
          student: { select: { name: true, nimOrNip: true } },
        },
      });

      // Record activity for lecturer monitoring log
      await prisma.learningActivity
        .create({
          data: {
            userId: input.studentId,
            classroomId: String(assignment.classroomId),
            type: "module_step",
            title: `Mengumpulkan Tugas: ${String(assignment.title)}`,
            description: input.content.trim().slice(0, 180),
            xpEarned: 25,
            metadata: JSON.stringify({
              assignmentId: input.assignmentId,
              classroomId: String(assignment.classroomId),
            }),
          } as unknown as Parameters<typeof prisma.learningActivity.create>[0]["data"],
        })
        .catch(() => {});

      const studentObj = saved.student as Record<string, unknown> | undefined;
      return {
        id: String(saved.id),
        assignmentId: String(saved.assignmentId),
        studentId: String(saved.studentId),
        studentName: studentObj?.name ? String(studentObj.name) : "Mahasiswa",
        studentNim: studentObj?.nimOrNip ? String(studentObj.nimOrNip) : "-",
        content: String(saved.content || ""),
        status: String(saved.status || "Dikumpulkan") as AssignmentSubmissionItem["status"],
        feedback: saved.feedback ? String(saved.feedback) : null,
        submittedAt: new Date(String(saved.submittedAt || Date.now())).toISOString(),
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("tidak ditemukan")) {
        throw err;
      }
      markDatabaseUnreachable(err);
    }
  }

  const store = readFallbackStore();
  if (!Array.isArray(store.submissions)) store.submissions = [];
  const existingIdx = store.submissions.findIndex(
    (s) => s.assignmentId === input.assignmentId && s.studentId === input.studentId,
  );
  const existingSub = existingIdx >= 0 ? store.submissions[existingIdx] : undefined;
  const subItem: AssignmentSubmissionItem = {
    id: existingSub?.id || `sub-${Date.now()}`,
    assignmentId: input.assignmentId,
    studentId: input.studentId,
    studentName: "Mahasiswa",
    studentNim: "-",
    content: input.content.trim(),
    status: "Dikumpulkan",
    feedback: null,
    submittedAt: new Date().toISOString(),
  };
  if (existingIdx >= 0) {
    store.submissions[existingIdx] = subItem;
  } else {
    store.submissions.unshift(subItem);
  }
  saveFallbackStore();
  return subItem;
}

export async function reviewAssignmentSubmission(input: {
  submissionId: string;
  status: "Dikumpulkan" | "Dinilai" | "Perlu Revisi";
  feedback?: string;
}): Promise<boolean> {
  const submissionDelegate = getDelegate("assignmentSubmission");
  if (isDatabaseReachable() && submissionDelegate) {
    try {
      await submissionDelegate.update({
        where: { id: input.submissionId },
        data: {
          status: input.status,
          feedback: input.feedback?.trim() || null,
        },
      });
      return true;
    } catch (err) {
      markDatabaseUnreachable(err);
    }
  }

  const store = readFallbackStore();
  const found = (store.submissions || []).find((s) => s.id === input.submissionId);
  if (found) {
    found.status = input.status;
    found.feedback = input.feedback?.trim() || null;
    saveFallbackStore();
    return true;
  }
  return false;
}
