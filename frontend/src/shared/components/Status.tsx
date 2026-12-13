export const Loading = () => (
  <p role="status" className="py-4 text-zinc-600">
    Loading…
  </p>
)

export const ErrorMessage = ({ message }: { message: string | null }) =>
  message ? (
    <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
      {message}
    </p>
  ) : null
