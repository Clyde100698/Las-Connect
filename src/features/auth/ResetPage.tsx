import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFeedback } from '../../components/feedback'
import { Button, Card, EmptyState, Field, PageTitle, SkeletonList } from '../../components/ui'
import { passwordChanged } from '../../lib/api'
import { friendlyError } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import { useAuth } from './AuthProvider'

/** first: the teacher signed in with the temporary password from the administrator. */
export function ResetPage({ first = false }: { first?: boolean }) {
  const { user, loading, recovery, endRecovery, reload, signOut } = useAuth()
  const navigate = useNavigate()
  const { toast } = useFeedback()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [errors, setErrors] = useState<{ password?: string; repeat?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  const leave = () => {
    endRecovery()
    navigate('/', { replace: true })
  }

  if (loading) return <SkeletonList rows={1} />
  if (!user) {
    return (
      <>
        <PageTitle title="Set new password" />
        <EmptyState title="This reset link is invalid or has expired.">
          <p className="mb-4">Ask for a new link from the sign-in screen.</p>
          <Button onClick={leave}>Go to sign in</Button>
        </EmptyState>
      </>
    )
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const found: typeof errors = {}
    if (password.length < 8) found.password = 'Use at least 8 characters.'
    if (repeat !== password) found.repeat = 'The passwords do not match.'
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      setErrors({
        form: error.code === 'same_password' ? 'Choose a password that is different from your old one.'
          : error.code === 'weak_password' ? 'This password is too easy to guess. Choose a stronger one.'
          : friendlyError(error),
      })
      return
    }
    if (first) {
      try {
        await passwordChanged()
      } catch (err) {
        setErrors({ form: friendlyError(err) })
        return
      }
      await reload()
      toast('Password saved. Welcome!')
      return
    }
    toast('Password changed')
    leave()
  }

  return (
    <>
      <PageTitle title={first ? 'Choose your own password' : 'Set new password'} intro={first ? `Welcome, ${user.first_name}! You signed in with a temporary password. Choose your own to continue.` : undefined} />
      <Card>
        <form onSubmit={(e) => void save(e)} noValidate className="space-y-4">
          <Field label="New password" hint="At least 8 characters." error={errors.password}>
            {(p) => <input {...p} className="control" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Field label="Repeat new password" error={errors.repeat}>
            {(p) => <input {...p} className="control" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />}
          </Field>
          {errors.form && <p role="alert" className="font-medium text-danger">{errors.form}</p>}
          <Button type="submit" busy={busy} className="w-full">Save password</Button>
          {first ? <Button variant="quiet" className="w-full" onClick={() => void signOut()}>Sign out</Button>
            : !recovery && <Button variant="quiet" className="w-full" onClick={leave}>Cancel</Button>}
        </form>
      </Card>
    </>
  )
}
