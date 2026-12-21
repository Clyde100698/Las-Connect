const PATHS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  library: 'M4 5a2 2 0 012-2h13v15H6a2 2 0 00-2 2V5zM4 20a2 2 0 002 1h13v-3',
  create: 'M12 5v14M5 12h14',
  review: 'M9 12l2 2 4-5M5 3h14v18H5z',
  submissions: 'M4 13l3-9h10l3 9v7H4v-7zm0 0h5l1 2h4l1-2h5',
  work: 'M5 3h10l4 4v14H5zM9 12h6M9 16h6',
  offline: 'M12 4v11m0 0l-4-4m4 4l4-4M4 20h16',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M16 4a4 4 0 010 7M18 14a7 7 0 014 7',
  reports: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  pdf: 'M6 2h8l5 5v15H6zM14 2v5h5M9 13h7M9 17h5',
  typed: 'M4 6V4h16v2M12 4v16M9 20h6',
  signout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9',
  back: 'M15 5l-7 7 7 7',
  search: 'M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15zM16 16l5 5',
  school: 'M12 3l10 5-10 5L2 8l10-5zM6 10.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-5.5M22 8v6',
  classes: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  next: 'M9 5l7 7-7 7',
  copy: 'M8 8V4h12v12h-4M4 8h12v12H4z',
  check: 'M5 13l4 4L19 7',
  close: 'M6 6l12 12M18 6L6 18',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor"
      strokeWidth={name === 'more' ? 3.5 : 1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
