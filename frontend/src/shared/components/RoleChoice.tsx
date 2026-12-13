import type { AccountType } from '../types/api'

const CHOICES: { value: AccountType; label: string }[] = [
  { value: 'customer', label: 'User' },
  { value: 'organizer', label: 'Event organizer' },
]

/** Two radio buttons drawn as one switch, so keyboards and screen readers treat them as a choice. */
export function RoleChoice({ value, onChange }: { value: AccountType; onChange: (value: AccountType) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Account type</legend>
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-500 p-1">
        {CHOICES.map((choice) => (
          <label key={choice.value}>
            <input
              type="radio"
              name="accountType"
              className="peer sr-only"
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <span className="flex min-h-10 cursor-pointer items-center justify-center rounded-md px-2 text-center text-sm font-medium text-zinc-700 hover:bg-zinc-100 peer-checked:bg-indigo-700 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-700">
              {choice.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
