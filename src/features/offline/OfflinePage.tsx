import { Link } from 'react-router-dom'
import { Cover } from '../../components/Cloth'
import { useFeedback } from '../../components/feedback'
import { Badge, Button, buttonClass, Card, EmptyState, PageTitle, QueryView } from '../../components/ui'
import { formatDateTime, formatSize } from '../../lib/dates'
import { OFFLINE_STATUS } from '../../lib/labels'
import { InstallCard } from '../home/InstallCard'
import { LasFacts } from '../las/LasBits'
import { useOffline } from './OfflineProvider'

export default function OfflinePage() {
  const { downloads, error, refetch, stateOf, download, remove, removeAll } = useOffline()
  const { confirm, toast } = useFeedback()

  const askRemove = async (id: string, title: string) => {
    if (await confirm({ title: 'Remove this download?', body: `"${title}" will be removed from this device. You can download it again while it is published.`, confirm: 'Remove', danger: true })) await remove(id)
  }
  const askRemoveAll = async () => {
    if (!(await confirm({ title: 'Remove all downloads?', body: 'Every saved LAS will be removed from this device. Unsent work is not affected.', confirm: 'Remove all', danger: true }))) return
    await removeAll()
    toast('All downloads removed')
  }

  return (
    <>
      <PageTitle title="Offline">
        {!!downloads?.length && <Button variant="danger" onClick={() => void askRemoveAll()}>Remove all downloads</Button>}
      </PageTitle>
      <QueryView query={{ data: downloads, error, isPending: !downloads, refetch }}>
        {(items) => items.length === 0 ? (
          <EmptyState title="Nothing is saved on this device."><Link className="link" to="/library">Find a LAS to download</Link></EmptyState>
        ) : (
          <>
            <p className="mb-3 text-muted">{items.length} saved, {formatSize(items.reduce((sum, d) => sum + d.size, 0))} in total.</p>
            <ul className="grid gap-3 md:grid-cols-2">
              {items.map((d) => {
                const state = stateOf(d.id)
                return (
                  <Card as="li" key={d.id} className="flex flex-col gap-2 !p-0 overflow-hidden">
                    <Cover subject={d.las.subject} seed={d.id} className="h-6" />
                    <div className="space-y-1 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-lg">{d.las.title}</h2>
                      <Badge {...OFFLINE_STATUS[state]} />
                    </div>
                    <LasFacts las={d.las} />
                    <p className="text-sm text-muted">Saved {formatDateTime(d.savedAt)}, {formatSize(d.size)}</p>
                    <div className="flex flex-wrap gap-2">
                      <Link className={buttonClass('primary')} to={`/las/${d.id}`} aria-label={`Open ${d.las.title}`}>Open</Link>
                      {state === 'update' && <Button variant="secondary" onClick={() => void download(d.id)}>Download update</Button>}
                      <Button variant="danger" onClick={() => void askRemove(d.id, d.las.title)}>Remove</Button>
                    </div>
                    </div>
                  </Card>
                )
              })}
            </ul>
          </>
        )}
      </QueryView>
      <InstallCard />
    </>
  )
}
