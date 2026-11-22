/** What website visitors can attach. The chat's file picker and the upload route share this list. */
export const VISITOR_FILE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "audio/mpeg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/ogg",
  "audio/webm",
  "audio/wav",
  "audio/x-wav",
  "video/mp4",
  "video/quicktime",
  "video/webm",
] as const

/** For the file picker: the types, plus extensions for systems that don't know some of them. */
export const VISITOR_FILE_ACCEPT = [...VISITOR_FILE_TYPES, ".csv", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".m4a", ".wav"].join(",")

export const VISITOR_FILE_HELP = "You can send images, PDFs, text and CSV files, Word, Excel and PowerPoint documents, audio, and MP4, MOV or WebM videos."

export const isVisitorFileType = (type: string) => (VISITOR_FILE_TYPES as readonly string[]).includes(type.toLowerCase())
