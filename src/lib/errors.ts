import { NOT_ALLOWED } from './labels'

interface ErrorLike {
  code?: string
  message?: string
  status?: number | string
  statusCode?: number | string
}

const asErrorLike = (e: unknown): ErrorLike => (typeof e === 'object' && e !== null ? (e as ErrorLike) : { message: String(e) })

/** An error whose message is already written for the user. */
export class UserError extends Error {}

export function isNetworkError(e: unknown): boolean {
  const { message = '', status } = asErrorLike(e)
  return status === 0 || /failed to fetch|networkerror|load failed|fetch failed|network request failed|aborted|timed? ?out/i.test(message)
}

/** The server understood the request and refused it. Retrying the same thing cannot succeed. */
export function isBusinessError(e: unknown): boolean {
  const code = asErrorLike(e).code ?? ''
  return code === 'P0001' || /^(22|23(503|514|502))/.test(code)
}

export function isPermissionError(e: unknown): boolean {
  const { code = '', message = '', status, statusCode } = asErrorLike(e)
  const http = Number(status ?? statusCode)
  return (
    code === '42501' || code === 'PGRST116' || code.startsWith('PGRST30') || http === 401 || http === 403 ||
    /row-level security|^not allowed$/i.test(message)
  )
}

export function friendlyError(e: unknown): string {
  if (e instanceof UserError) return e.message
  if (isNetworkError(e)) return 'No internet connection. Check your signal and try again.'
  if (isPermissionError(e)) return NOT_ALLOWED
  const { code, message } = asErrorLike(e)
  if (code === 'P0001' && message) return message
  // The app is newer than the database: an update file in the supabase folder has not been run yet.
  if (code === 'PGRST202' || code === 'PGRST205') return 'The database needs an update before this works. Ask the person who manages Supabase to run the newest update file.'
  return 'Something went wrong. Please try again.'
}
