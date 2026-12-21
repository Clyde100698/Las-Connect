import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useFeedback } from '../../components/feedback'
import { Button, EmptyState, Field, FilterSelect, LoadMore, Modal, PageTitle, QueryView } from '../../components/ui'
import { listProfiles, listSections, updateProfile, type PeopleFilter } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import { ROLE_LABEL, ROLES } from '../../lib/labels'
import { sectionName } from '../../lib/school'
import type { Profile, Role } from '../../lib/types'
import { useDebounced } from '../../lib/useDebounced'
import { useFilters } from '../../lib/useFilters'
import { usePaged } from '../../lib/usePaged'
import { useUser } from '../auth/AuthProvider'
import { AddTeacher } from './AddTeacher'

export default function UsersPage() {
  const { get, set } = useFilters()
  const sections = useQuery({ queryKey: ['sections'], queryFn: listSections })
  const search = useDebounced(get('q').trim())
  const filter: PeopleFilter = { search: search || undefined, role: (get('role') || undefined) as Role | undefined, section: get('section') || undefined }
  const query = usePaged(['users', 'list', filter], (page) => listProfiles(filter, page))
  const options = (sections.data ?? []).map((s) => [s.id, sectionName(s)] as const)
  return (
    <>
      <PageTitle title="Users" intro="Add teachers here. Learners join by themselves with their class code."><AddTeacher /></PageTitle>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="col-span-2 block sm:col-span-1">
          <span className="mb-1 block text-sm font-medium text-muted">Search name or email</span>
          <input type="search" className="control" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
        </label>
        <FilterSelect label="Role" value={get('role')} onChange={(v) => set({ role: v })} options={[['', 'All'], ...ROLES.map((r) => [r, ROLE_LABEL[r]] as const)]} />
        <FilterSelect label="Section" value={get('section')} onChange={(v) => set({ section: v })} options={[['', 'All'], ['none', 'No section'], ...options]} />
      </div>
      <QueryView query={query}>
        {(rows) => rows.length === 0 ? <EmptyState title="No users found." /> : (
          <>
            <table className="block w-full overflow-hidden rounded-2xl md:table md:bg-surface">
              <thead className="sr-only md:not-sr-only md:table-header-group">
                <tr className="text-left text-sm text-muted">
                  <th className="p-3">Name and email</th><th className="p-3">Role</th><th className="p-3">Section</th><th className="p-3">Active</th>
                </tr>
              </thead>
              <tbody className="block space-y-2 md:table-row-group">{rows.map((p) => <UserRow key={p.id} person={p} sections={options} />)}</tbody>
            </table>
            <LoadMore query={query} />
          </>
        )}
      </QueryView>
    </>
  )
}

const CELL = 'block px-3 py-1 md:table-cell md:border-t md:border-line md:px-3 md:py-1.5'

function UserRow({ person, sections }: { person: Profile; sections: (readonly [string, string])[] }) {
  const me = useUser()
  const queryClient = useQueryClient()
  const { confirm, toast } = useFeedback()
  const [busy, setBusy] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const self = person.id === me.id
  const selfTip = self ? 'You cannot change your own role or deactivate yourself.' : undefined
  const name = person.full_name || person.email || 'this user'

  const apply = async (change: Parameters<typeof updateProfile>[1]) => {
    setBusy(true)
    try {
      await updateProfile(person.id, change)
      await queryClient.invalidateQueries({ predicate: (q) => ['users', 'reports', 'sections', 'me', 'submissions'].includes(String(q.queryKey[0])) })
      toast(`Saved changes for ${name}`)
    } catch (e) {
      toast(friendlyError(e), 'error')
    } finally {
      setBusy(false)
    }
  }
  const changeRole = async (role: Role) => {
    if (await confirm({ title: 'Change this role?', body: `${name} will become: ${ROLE_LABEL[role]}.${role === 'admin' ? ' Administrators run the school and cannot teach.' : ''}${person.role === 'teacher' ? ' They will be removed from their classes, advisory and subjects.' : ''}`, confirm: 'Change role' })) await apply({ role })
  }
  const changeActive = async (active: boolean) => {
    if (active || (await confirm({ title: 'Deactivate this account?', body: `${name} will no longer be able to use LAS CONNECT until you activate the account again.`, confirm: 'Deactivate', danger: true }))) {
      await apply({ active })
    }
  }

  return (
    <tr className="block rounded-2xl bg-surface py-2 md:table-row md:border-0">
      <td className={CELL}>
        <p className="flex flex-wrap items-center gap-x-3 font-semibold">{person.list_name || 'No name'}{self && <span className="font-normal text-muted">(you)</span>}
          <button type="button" className="link -my-2 min-h-[2.75rem] text-sm" aria-label={`Edit name of ${name}`} disabled={busy} onClick={() => setRenaming(true)}>Edit name</button></p>
        <p className="text-sm text-muted">{person.email}</p>
        {renaming && <RenameForm person={person} onClose={() => setRenaming(false)} onSave={(change) => { setRenaming(false); void apply(change) }} />}
      </td>
      <td className={CELL} title={selfTip}>
        <label className="flex items-center gap-3"><span className="w-16 shrink-0 text-sm text-muted md:sr-only">Role</span>
          <select className="control" aria-label={`Role of ${name}`} title={selfTip} disabled={busy || self} value={person.role} onChange={(e) => void changeRole(e.target.value as Role)}>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </label>
      </td>
      <td className={CELL}>
        {person.role === 'learner' ? (
          <label className="flex items-center gap-3"><span className="w-16 shrink-0 text-sm text-muted md:sr-only">Section</span>
            <select className="control" aria-label={`Section of ${name}`} disabled={busy} value={person.section?.active ? (person.section_id ?? '') : ''} onChange={(e) => void apply({ section_id: e.target.value || null })}>
              <option value="">No section</option>
              {sections.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        ) : <span className="hidden text-muted md:inline">–</span>}
      </td>
      <td className={CELL} title={selfTip}>
        <label className="flex min-h-[2.75rem] items-center gap-3"><span className="w-16 shrink-0 text-sm text-muted md:sr-only">Active</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(var(--brand))]" aria-label={`${name} is active`} title={selfTip} disabled={busy || self} checked={person.active} onChange={(e) => void changeActive(e.target.checked)} />
          <span>{person.active ? 'Active' : 'Inactive'}</span>
        </label>
      </td>
    </tr>
  )
}

function RenameForm({ person, onClose, onSave }: { person: Profile; onClose: () => void; onSave: (change: Pick<Profile, 'first_name' | 'last_name'>) => void }) {
  const [last, setLast] = useState(person.last_name)
  const [first, setFirst] = useState(person.first_name)
  const [tried, setTried] = useState(false)
  const save = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (last.trim() && first.trim()) onSave({ last_name: last.trim(), first_name: first.trim() })
  }
  return (
    <Modal title="Edit name" onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-4">
        <Field label="Last name" error={tried && !last.trim() ? 'Enter a last name.' : undefined}>
          {(p) => <input {...p} className="control" maxLength={50} value={last} onChange={(e) => setLast(e.target.value)} />}
        </Field>
        <Field label="First name" error={tried && !first.trim() ? 'Enter a first name.' : undefined}>
          {(p) => <input {...p} className="control" maxLength={50} value={first} onChange={(e) => setFirst(e.target.value)} />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save</Button>
        </div>
      </form>
    </Modal>
  )
}
