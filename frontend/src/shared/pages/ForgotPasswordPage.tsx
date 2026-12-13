import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { forgotPassword } from '../api/auth'
import { AuthCard } from '../components/AuthCard'
import { ErrorMessage } from '../components/Status'
import { TextField } from '../components/TextField'
import { useAction } from '../hooks/useAction'
import { usePageTitle } from '../hooks/usePageTitle'

export function ForgotPasswordPage() {
  usePageTitle('Forgot password')
  const action = useAction()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState<string | null>(null)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await action.run('send', async () => setSent((await forgotPassword(email)).message))
  }

  return (
    <AuthCard title="Forgot password" onSubmit={onSubmit}>
      {sent ? (
        <p role="status">{sent}</p>
      ) : (
        <>
          <ErrorMessage message={action.error} />
          <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn-primary" disabled={action.busyId !== null}>
            Send reset link
          </button>
        </>
      )}
      <Link to="/login" className="link justify-self-start text-sm">
        Back to log in
      </Link>
    </AuthCard>
  )
}
