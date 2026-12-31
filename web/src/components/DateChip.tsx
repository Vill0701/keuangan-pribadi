// Pemilih tanggal ringkas: 7 hari terakhir, atau tanggal lain lewat kalender.

import { useMemo, useState } from 'react'
import { addDays, shortDayLabel, todayIso } from '../lib/format.ts'

const OTHER_DATE = 'lainnya'
const RECENT_DAYS = 7

export function DateChip({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const today = todayIso()
  const recentDates = useMemo(() => Array.from({ length: RECENT_DAYS }, (_, i) => addDays(today, -i)), [today])
  const [pickAnyDate, setPickAnyDate] = useState(() => !recentDates.includes(value))
  return (
    <label className="meta-chip">
      <span aria-hidden="true">📅</span>
      <span className="visually-hidden">Tanggal</span>
      {pickAnyDate ? (
        <input type="date" value={value} onChange={e => e.target.value && onChange(e.target.value)} />
      ) : (
        <select value={value} onChange={e => (e.target.value === OTHER_DATE ? setPickAnyDate(true) : onChange(e.target.value))}>
          {recentDates.map((iso, i) => (
            <option key={iso} value={iso}>{i === 0 ? 'Hari ini' : i === 1 ? 'Kemarin' : shortDayLabel(iso)}</option>
          ))}
          <option value={OTHER_DATE}>Tanggal lain…</option>
        </select>
      )}
    </label>
  )
}
