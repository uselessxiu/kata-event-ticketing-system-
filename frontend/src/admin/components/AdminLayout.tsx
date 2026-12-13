import { AppShell } from '../../shared/components/AppShell'

export function AdminLayout() {
  return (
    <AppShell
      home="/admin"
      brand={
        <>
          Event Tickets
          <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-xs font-medium text-white">Admin</span>
        </>
      }
      nav={[
        { to: '/admin', label: 'Dashboard', end: true },
        { to: '/', label: 'View site', end: true },
      ]}
    />
  )
}
