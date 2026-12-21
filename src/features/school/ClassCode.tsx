import qrcode from 'qrcode-generator'
import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useFeedback } from '../../components/feedback'
import { Icon } from '../../components/Icon'
import { Button } from '../../components/ui'
import { SCHOOL } from '../../lib/labels'
import { joinLink, sectionName, showCode } from '../../lib/school'
import type { Section } from '../../lib/types'

/** Always dark on white, so phones can read it in dark mode too. */
function Qr({ text, className = '' }: { text: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const n = qr.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 2} ${y + 2}h1v1h-1z`
    return { size: n + 4, path: d }
  }, [text])
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code to join this section" shapeRendering="crispEdges" className={`rounded-xl ${className}`}>
      <rect width={size} height={size} fill="#fff" /><path d={path} fill="#092e1e" />
    </svg>
  )
}

/** The code learners use to join a section, as text, QR and link. */
export function ClassCode({ section, onPrint }: { section: Section; onPrint?: () => void }) {
  const { toast } = useFeedback()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(joinLink(section.join_code))
      toast('Link copied')
    } catch {
      toast('Could not copy. Write down the code instead.', 'error')
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl bg-loom p-4 text-white">
      <Qr text={joinLink(section.join_code)} className="h-28 w-28" />
      <div className="min-w-[14rem] flex-1">
        <p>Class code of <span className="font-semibold">{sectionName(section)}</span></p>
        <p className="font-display text-3xl font-black tracking-wider text-gold">{showCode(section.join_code)}</p>
        <p className="max-w-prose text-sm text-white/90">Learners scan the QR, or type the code when they create an account. Share it only with this section.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="sun" onClick={() => void copy()}><Icon name="copy" />Copy link</Button>
          {onPrint && <Button variant="secondary" onClick={onPrint}>Print</Button>}
        </div>
      </div>
    </div>
  )
}

/** One poster per section, sent to the printer as soon as it is on the page. */
export function PrintCodes({ sections, onDone }: { sections: Section[]; onDone: () => void }) {
  useEffect(() => {
    window.addEventListener('afterprint', onDone)
    const timer = setTimeout(() => window.print(), 100)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('afterprint', onDone)
    }
  }, [onDone])
  return createPortal(
    <div className="print-sheet hidden text-black print:block">
      {sections.map((s) => (
        <div key={s.id} className="flex h-[95vh] break-after-page flex-col items-center justify-center gap-6 text-center">
          <p className="text-2xl">{SCHOOL}</p>
          <p className="font-display text-7xl font-black">{sectionName(s)}</p>
          <Qr text={joinLink(s.join_code)} className="h-80 w-80" />
          <p className="font-display text-6xl font-black tracking-wider">{showCode(s.join_code)}</p>
          <p className="text-xl">Scan this, or open {window.location.host} and create an account with this class code.</p>
        </div>
      ))}
    </div>,
    document.body,
  )
}
