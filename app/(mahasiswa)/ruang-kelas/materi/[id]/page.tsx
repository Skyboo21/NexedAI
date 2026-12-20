import ClassroomAdaptiveMaterialView from "../../../../../src/components/ClassroomAdaptiveMaterialView";

export const metadata = {
  title: "Belajar Adaptif Materi Kelas | NexedAI",
  description:
    "Pelajari materi dari dosen secara langsung dengan ringkasan AI, tahapan belajar, kuis, dan AI Tutor.",
};

export default function ClassroomMaterialAdaptivePage({ params }: { params: { id: string } }) {
  return <ClassroomAdaptiveMaterialView materialId={params.id} />;
}
