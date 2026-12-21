/** Same rule as public.is_allowed_video_url() in supabase/schema.sql. Keep the two in step. */
const VIDEO_URL =
  /^https:\/\/([a-z0-9-]+\.)*(youtube\.com|youtu\.be|drive\.google\.com|docs\.google\.com|facebook\.com|fb\.watch|tiktok\.com|vimeo\.com|dropbox\.com|onedrive\.live\.com|1drv\.ms)(\/|$)/i

export const VIDEO_URL_ERROR =
  'Video link must be a https link from YouTube, Google Drive, Facebook, TikTok, Vimeo, Dropbox or OneDrive.'

export const MAX_ANSWER = 5000
export const MAX_PDF_BYTES = 10 * 1024 * 1024

export function isAllowedVideoUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && url.length <= 500 && !/\s/.test(url) && VIDEO_URL.test(url)
}

/** Host name for display, e.g. "youtube.com". Call only with a link that passed isAllowedVideoUrl. */
export function videoHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'link'
  }
}

export interface WorkErrors {
  answer?: string
  video?: string
  form?: string
}

export function validateWork(answer: string, video: string): WorkErrors {
  const errors: WorkErrors = {}
  const a = answer.trim()
  const v = video.trim()
  if (a.length > MAX_ANSWER) errors.answer = 'Answer is too long (max 5000 characters).'
  if (v && !isAllowedVideoUrl(v)) errors.video = VIDEO_URL_ERROR
  if (!a && !v) errors.form = 'Add an answer or a video link.'
  return errors
}

export function validatePdf(file: Pick<File, 'type' | 'size'>): string | null {
  if (file.type !== 'application/pdf') return 'Only PDF files are accepted. Save your file as a PDF and try again.'
  if (file.size === 0) return 'This PDF is empty. Choose another file.'
  if (file.size > MAX_PDF_BYTES) return 'This PDF is larger than 10 MB. Make it smaller and try again.'
  return null
}

export interface LasForm {
  title: string
  subject_id: string
  grade: string
  term: string
  week: string
  competency: string
  objectives: string
  due_date: string
  body_md: string
}

export type LasFormErrors = Partial<Record<keyof LasForm | 'file', string>>

export function validateLas(form: LasForm): LasFormErrors {
  const errors: LasFormErrors = {}
  const title = form.title.trim()
  if (title.length < 3 || title.length > 150) errors.title = 'Title must be 3 to 150 characters.'
  if (!form.subject_id) errors.subject_id = 'Choose a subject.'
  if (!/^([7-9]|1[0-2])$/.test(form.grade)) errors.grade = 'Choose a grade.'
  if (!/^[1-3]$/.test(form.term)) errors.term = 'Choose a term.'
  if (!form.competency.trim()) errors.competency = 'Enter the learning competency or its code.'
  if (form.week.trim()) {
    const week = Number(form.week)
    if (!Number.isInteger(week) || week < 1 || week > 20) errors.week = 'Week must be a whole number from 1 to 20.'
  }
  return errors
}
