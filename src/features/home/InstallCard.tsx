import { Button } from '../../components/ui'
import { isIosBrowser, useInstallPrompt } from '../../lib/install'

/** Offers to install the app. The browser decides late whether it can, so place this where it pushes nothing down. */
export function InstallCard() {
  const install = useInstallPrompt()
  if (install) {
    return (
      <div className="my-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-soft p-4">
        <p className="font-semibold">Put LAS CONNECT on your home screen so it opens like an app, even offline.</p>
        <Button onClick={install}>Install app</Button>
      </div>
    )
  }
  return isIosBrowser() ? <p className="my-6 rounded-xl bg-info-soft p-4 text-info">To install this app, tap Share, then Add to Home Screen.</p> : null
}
