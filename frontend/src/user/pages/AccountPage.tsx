import { useState, type FormEvent } from 'react'
import { updateProfile } from '../../shared/api/auth'
import { useAuth } from '../../shared/auth/useAuth'
import { ErrorMessage } from '../../shared/components/Status'
import { TextField } from '../../shared/components/TextField'
import { useAction } from '../../shared/hooks/useAction'
import { usePageTitle } from '../../shared/hooks/usePageTitle'

const MIN_PASSWORD_LENGTH = 8 // mirrors the backend rule

const Saved = ({ message }: { message: string | null }) =>
  message ? (
    <p role="status" className="rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
      {message}
    </p>
  ) : null

export function AccountPage() {
  const { user, updateUser } = useAuth()
  usePageTitle('Account')

  const profile = useAction()
  const password = useAction()
  const [name, setName] = useState(user?.name ?? '')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [nameSaved, setNameSaved] = useState<string | null>(null)
  const [passwordSaved, setPasswordSaved] = useState<string | null>(null)

  const saveName = async (e: FormEvent) => {
    e.preventDefault()
    setNameSaved(null)
    if (await profile.run('name', async () => updateUser(await updateProfile({ name })))) setNameSaved('Name saved.')
  }

  const savePassword = async (e: FormEvent) => {
    e.preventDefault()
    setPasswordSaved(null)
    const changed = await password.run('password', () => updateProfile({ currentPassword: current, newPassword: next }))
    if (changed) {
      setCurrent('')
      setNext('')
      setPasswordSaved('Password changed.')
    }
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
      <p className="mt-1 text-zinc-600">{user?.email}</p>
      {user?.accountId && (
        <p className="mt-1 text-zinc-600">
          Your ID: <strong className="font-semibold text-zinc-900 tabular-nums">{user.accountId}</strong>
        </p>
      )}

      <div className="mt-6 grid max-w-md gap-6">
        <form className="card grid gap-4" onSubmit={saveName}>
          <h2 className="font-semibold">Your name</h2>
          <TextField label="Name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
          <ErrorMessage message={profile.error} />
          <Saved message={nameSaved} />
          <button className="btn-primary justify-self-start" disabled={profile.busyId !== null}>
            Save name
          </button>
        </form>

        <form className="card grid gap-4" onSubmit={savePassword}>
          <h2 className="font-semibold">Change password</h2>
          <TextField label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
          <ErrorMessage message={password.error} />
          <Saved message={passwordSaved} />
          <button className="btn-primary justify-self-start" disabled={password.busyId !== null}>
            Change password
          </button>
        </form>
      </div>
    </>
  )
}
