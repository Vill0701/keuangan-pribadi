// Mode "Banyak": beberapa transaksi dalam satu tanggal, disimpan sekaligus.

import { useRef, useState, type KeyboardEvent } from 'react'
import type { Akun, DataKeuangan, Kategori, Transaksi } from '../types.ts'
import { formatNumber, formatRupiah } from '../lib/format.ts'
import {
  buildBatch, defaultAccount, isBlankRow, LAST_ACCOUNT_KEY, MODES, newRow, parseAmount, rowTarget, type BatchRow, type Mode,
} from '../lib/entry.ts'
import { save } from '../lib/storage.ts'
import type { History, Target } from '../lib/suggest.ts'
import { DateChip } from './DateChip.tsx'

interface Props {
  data: DataKeuangan
  history: History
  rows: BatchRow[]
  onRowsChange: (rows: BatchRow[]) => void
  date: string
  onDateChange: (iso: string) => void
  liquid: Akun[]
  people: Akun[]
  transferable: Akun[]
  categoriesFor: (mode: Mode) => Kategori[]
  onSave: (list: Transaksi[]) => void
}

const targetValue = (t: Target | null) => (t ? `${t.kind}|${t.nama}` : '')

function parseTarget(value: string): Target | null {
  if (!value) return null
  const split = value.indexOf('|')
  return { kind: value.slice(0, split) as Target['kind'], nama: value.slice(split + 1) }
}

export function BatchForm({
  data, history, rows, onRowsChange, date, onDateChange, liquid, people, transferable, categoriesFor, onSave,
}: Props) {
  const [errors, setErrors] = useState<Map<string, string>>(() => new Map())
  const [notice, setNotice] = useState('')
  const [focusId, setFocusId] = useState('')
  const listRef = useRef<HTMLOListElement>(null)

  const filled = rows.filter(r => !isBlankRow(r))
  const totals = MODES
    .map(m => ({ ...m, sum: filled.reduce((sum, r) => (r.mode === m.id ? sum + Number(r.digits) : sum), 0) }))
    .filter(m => m.sum > 0 || m.id === 'keluar')

  function update(id: string, patch: Partial<BatchRow>) {
    onRowsChange(rows.map(r => (r.id === id ? { ...r, ...patch } : r)))
    clearError(id)
  }

  function clearError(id: string) {
    setNotice('')
    if (errors.has(id)) setErrors(new Map([...errors].filter(([key]) => key !== id)))
  }

  function addRow() {
    const row = newRow(rows[rows.length - 1])
    onRowsChange([...rows, row])
    setFocusId(row.id)
  }

  function removeRow(row: BatchRow) {
    const rest = rows.filter(r => r.id !== row.id)
    onRowsChange(rest.length ? rest : [newRow(row)])
    clearError(row.id)
  }

  function submit() {
    const result = buildBatch(rows, date, data, history)
    setErrors(result.errors)
    if (result.errors.size) {
      setNotice(`${result.errors.size} baris belum lengkap. Belum ada yang disimpan.`)
      const firstBad = rows.findIndex(r => result.errors.has(r.id))
      listRef.current?.children[firstBad]?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (!result.transactions.length) return setNotice('Isi minimal satu transaksi')
    for (const r of filled) if (r.mode !== 'transfer') save(LAST_ACCOUNT_KEY + r.mode, r.account)
    onSave(result.transactions)
  }

  // Enter pindah ke isian berikutnya; di isian terakhir menambah baris baru.
  function handleEnter(e: KeyboardEvent<HTMLOListElement>) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    const inputs = [...e.currentTarget.querySelectorAll('input')]
    const next = inputs[inputs.indexOf(e.target) + 1]
    if (next) next.focus()
    else addRow()
  }

  return (
    <>
      <div className="meta-row batch-date">
        <DateChip value={date} onChange={onDateChange} />
      </div>
      <div className="sheet-body">
        <ol className="batch-list" ref={listRef} onKeyDown={handleEnter}>
          {rows.map((row, i) => {
            const target = rowTarget(row, data, history)
            const error = errors.get(row.id)
            const nomor = `baris ${i + 1}`
            const accounts = row.mode === 'transfer' ? transferable : liquid
            return (
              <li key={row.id} className={`batch-row${error ? ' invalid' : ''}`}>
                <div className="batch-line">
                  <input className="input" type="text" value={row.description} maxLength={200} autoComplete="off"
                    enterKeyHint="next" placeholder="Keterangan" aria-label={`Keterangan ${nomor}`}
                    autoFocus={row.id === focusId}
                    onChange={e => update(row.id, { description: e.target.value })} />
                  <input className="input batch-amount" type="text" inputMode="numeric" autoComplete="off" enterKeyHint="next"
                    placeholder="Rp 0" aria-label={`Nominal ${nomor}`}
                    value={row.digits ? formatNumber(Number(row.digits)) : ''}
                    onChange={e => update(row.id, { digits: parseAmount(e.target.value, row.digits) })} />
                  <button type="button" className="batch-remove" aria-label={`Hapus ${nomor}`} onClick={() => removeRow(row)}>✕</button>
                </div>
                <div className="batch-line">
                  <select className="batch-select" value={row.mode} aria-label={`Jenis ${nomor}`}
                    onChange={e => {
                      const mode = e.target.value as Mode
                      update(row.id, { mode, chosen: null, to: '', account: defaultAccount(mode, liquid) })
                    }}>
                    {MODES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                  {row.mode !== 'transfer' && (
                    <select className="batch-select target" value={targetValue(target)} aria-label={`Kategori ${nomor}`}
                      onChange={e => update(row.id, { chosen: parseTarget(e.target.value) })}>
                      <option value="">Kategori…</option>
                      {categoriesFor(row.mode).map(k => (
                        <option key={k.nama} value={targetValue({ kind: 'kategori', nama: k.nama })}>
                          {k.ikon} {k.nama}{!row.chosen && target?.nama === k.nama ? ' ✨' : ''}
                        </option>
                      ))}
                      {people.length > 0 && (
                        <optgroup label={row.mode === 'keluar' ? 'Bayarin / pinjamkan ke' : 'Terima dari'}>
                          {people.map(p => (
                            <option key={p.nama} value={targetValue({ kind: 'orang', nama: p.nama })}>👤 {p.nama}</option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  )}
                  <select className="batch-select" value={row.account}
                    aria-label={`${row.mode === 'transfer' ? 'Akun asal' : 'Akun'} ${nomor}`}
                    onChange={e => update(row.id, { account: e.target.value })}>
                    {accounts.map(a => <option key={a.nama} value={a.nama}>{a.nama}</option>)}
                  </select>
                  {row.mode === 'transfer' && (
                    <select className="batch-select" value={row.to} aria-label={`Akun tujuan ${nomor}`}
                      onChange={e => update(row.id, { to: e.target.value })}>
                      <option value="">Ke…</option>
                      {transferable.map(a => <option key={a.nama} value={a.nama}>{a.nama}</option>)}
                    </select>
                  )}
                </div>
                {error && <p className="note error">{error}</p>}
              </li>
            )
          })}
        </ol>
        <button type="button" className="btn block" onClick={addRow}>+ Tambah baris</button>
      </div>
      <div className="sheet-footer">
        {notice && <p className="note error" role="alert">{notice}</p>}
        <p className="batch-totals">{totals.map(m => `${m.label} ${formatRupiah(m.sum)}`).join(' · ')}</p>
        <button type="button" className="btn primary block" onClick={submit}>
          {filled.length ? `Simpan ${filled.length} transaksi` : 'Simpan'}
        </button>
      </div>
    </>
  )
}
