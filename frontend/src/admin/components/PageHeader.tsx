import type { ReactNode } from 'react'
import { usePageTitle } from '../../shared/hooks/usePageTitle'

/** Page heading with an optional primary action beside it. Also sets the tab title. */
export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  usePageTitle(title)
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-zinc-600">{description}</p>}
      </div>
      {action}
    </div>
  )
}
