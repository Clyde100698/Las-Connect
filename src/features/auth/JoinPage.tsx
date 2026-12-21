import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useFeedback } from '../../components/feedback'
import { Button, Card, EmptyState, Field, PageTitle } from '../../components/ui'
import { joinSection } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import { sectionName, showCode } from '../../lib/school'
import { useAuth, useUser } from './AuthProvider'

/** For a learner who is signed in without a section: first day, or a new school year. */
export function JoinForm({ code: given = '' }: { code?: string }) {
  const { reload } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { toast } = useFeedback()
  const [code, setCode] = useState(given.length === 8 ? showCode(given) : given)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const join = async (e: FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return setError('Enter your class code.')
    setBusy(true)
    try {
      await joinSection(code)
      await reload()
      toast('You joined your section')
      navigate('/', { replace: true })
      await queryClient.invalidateQueries()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={(e) => void join(e)} noValidate className="flex flex-wrap items-start gap-3">
      <Field label="Class code" error={error} className="min-w-[14rem] flex-1">
        {(p) => <input {...p} className="control font-display text-2xl font-bold tracking-wider" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="K7MQ-4XPA" value={code} onChange={(e) => { setCode(e.target.value); setError(undefined) }} />}
      </Field>
      <Button type="submit" variant="sun" busy={busy} className="sm:mt-8">Join section</Button>
    </form>
  )
}

export function JoinPage() {
  const user = useUser()
  const [params] = useSearchParams()
  if (user.role !== 'learner') return <EmptyState title="Class codes are for learners.">You are signed in as staff, so you do not need to join a section.</EmptyState>
  return (
    <>
      <PageTitle title="Join a section" intro={user.section ? `You are in ${sectionName(user.section)} now. Joining another section moves you there.` : 'Your adviser has the code.'} />
      <Card><JoinForm code={params.get('code') ?? ''} /></Card>
    </>
  )
}
