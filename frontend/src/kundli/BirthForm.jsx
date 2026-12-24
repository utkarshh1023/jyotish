import { useState } from 'react'
import { useApp } from '../lib/app'
import { checkBirth, emptyBirth } from '../lib/data'
import { Button, Input } from '../ui/kit'
import PlaceInput from '../ui/PlaceInput'

export function BirthFields({ value, onChange, errors = {}, withName = true }) {
  const { t } = useApp()
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {withName && <Input className="sm:col-span-2" label={t('Name', 'नाम')} value={value.label} onChange={set('label')} autoComplete="off" maxLength={120} />}
      <Input label={t('Birth date', 'जन्म तिथि')} type="date" value={value.date} onChange={set('date')} error={errors.date} />
      <Input label={t('Birth time', 'जन्म समय')} type="time" value={value.time} onChange={set('time')} error={errors.time} />
      <div className="sm:col-span-2"><PlaceInput value={value.place} onChange={(place) => onChange({ ...value, place })} error={errors.place} /></div>
    </div>
  )
}

export default function BirthForm({ onSubmit, busy, action, children, initial = emptyBirth }) {
  const { t } = useApp()
  const [b, setB] = useState(initial)
  const [errors, setErrors] = useState({})
  return (
    <form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); const x = checkBirth(b, t); setErrors(x); if (!Object.keys(x).length) onSubmit(b) }}>
      <BirthFields value={b} onChange={setB} errors={errors} />
      {children}
      <Button type="submit" busy={busy} className="w-full">{action}</Button>
    </form>
  )
}
