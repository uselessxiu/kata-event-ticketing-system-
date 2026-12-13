import type { FormEventHandler, ReactNode } from 'react'

/** Centred card used by the login and register forms. */
export function AuthCard({
  title,
  onSubmit,
  children,
}: {
  title: string
  onSubmit: FormEventHandler<HTMLFormElement>
  children: ReactNode
}) {
  return (
    <form className="card mx-auto mt-4 grid max-w-sm gap-4 sm:mt-10 sm:p-7" onSubmit={onSubmit}>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </form>
  )
}
