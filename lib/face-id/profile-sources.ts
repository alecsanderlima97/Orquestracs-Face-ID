import type { FaceProfileSource } from "@/app/components/FaceCamera";
import type { FaceIdSource } from "@/lib/services/face-id";

// Converte os cadastros faciais do servidor em referencias para a camera (ate 3 fotos por pessoa).
export function toFaceProfileSources(registered: FaceIdSource[]): FaceProfileSource[] {
  return registered.flatMap((employee) => employee.photoUrls.slice(0, 3).map((photoUrl) => ({
    adaptiveDescriptors: employee.adaptiveDescriptors,
    employeeId: employee.employeeId,
    name: employee.name,
    photoUrl,
    punchMode: employee.punchMode || "automatic",
    schedule: employee.schedule
      ? {
          breakEnd: employee.schedule.breakEnd || "13:00",
          breakStart: employee.schedule.breakStart || "11:30",
          end: employee.schedule.end || "17:15",
          periods: employee.schedule.periods,
          start: employee.schedule.start || "07:00",
          toleranceMinutes: employee.schedule.toleranceMinutes || 10,
        }
      : undefined,
  })));
}
