import type { LocalFileAttachment } from '@/lib/localFiles'

export type MedicalRecord = {
  id: number | string
  date: string
  type: string
  description: string
  doctor: string
  status: string
  patientName?: string
  attachment?: LocalFileAttachment
  filePath?: string | null
  mimeType?: string | null
  sizeBytes?: number | null
}
