export const Loading = () => <p className="muted">Loading…</p>

export const ErrorMessage = ({ message }: { message: string | null }) =>
  message ? (
    <p className="error" role="alert">
      {message}
    </p>
  ) : null
