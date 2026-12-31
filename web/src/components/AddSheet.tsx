// Lembar "Catat": nominal lewat keypad, kategori ditebak dari keterangan, simpan.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Akun, DataKeuangan, Transaksi } from '../types.ts'
import { isLiquid } from '../lib/calc.ts'
import {
  buildTransaction, defaultAccount, isBlankRow, LAST_ACCOUNT_KEY, MAX_DIGITS, MODES, type BatchRow, type Mode,
} from '../lib/entry.ts'
import { formatNumber, formatRupiah, todayIso } from '../lib/format.ts'
import { newId, save } from '../lib/storage.ts'
import { suggestTarget, type History, type Target } from '../lib/suggest.ts'
import { BatchForm } from './BatchForm.tsx'
import { DateChip } from './DateChip.tsx'

interface Props {
  data: DataKeuangan
  history: History
  initial: Transaksi | null
  onSave: (tx: Transaksi) => void
  onSaveMany: (list: Transaksi[]) => void
  onDelete: (id: string) => void
  onClose: () => void
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'back']

const byOrder = (a: Akun, b: Akun) => a.urutan - b.urutan
const sameTarget = (a: Target | null, b: Target) => Boolean(a) && a?.kind === b.kind && a?.nama === b.nama

interface InitialValues {
  mode: Mode
  target: Target | null
  account: string
  from: string
  to: string
}

function initialValues(data: DataKeuangan, initial: Transaksi | null, liquid: Akun[]): InitialValues {
  const blank = { target: null, account: defaultAccount('keluar', liquid), from: liquid[0]?.nama ?? '', to: '' }
  if (!initial) return { mode: 'keluar', ...blank }
  if (initial.tipe !== 'transfer') {
    return { ...blank, mode: initial.tipe, target: { kind: 'kategori', nama: initial.kategori }, account: initial.akun }
  }
  const isPerson = (name: string) => data.akun.some(a => a.nama === name && a.jenis === 'orang')
  if (isPerson(initial.akun_tujuan)) {
    return { ...blank, mode: 'keluar', target: { kind: 'orang', nama: initial.akun_tujuan }, account: initial.akun }
  }
  if (isPerson(initial.akun)) {
    return { ...blank, mode: 'masuk', target: { kind: 'orang', nama: initial.akun }, account: initial.akun_tujuan }
  }
  return { ...blank, mode: 'transfer', from: initial.akun, to: initial.akun_tujuan }
}

export function AddSheet({ data, history, initial, onSave, onSaveMany, onDelete, onClose }: Props) {
  const active = useMemo(() => data.akun.filter(a => a.aktif).sort(byOrder), [data.akun])
  const liquid = useMemo(() => active.filter(isLiquid), [active])
  const people = useMemo(() => active.filter(a => a.jenis === 'orang'), [active])
  const transferable = useMemo(() => active.filter(a => a.jenis !== 'orang'), [active])

  const [start] = useState(() => initialValues(data, initial, liquid))
  const [mode, setMode] = useState<Mode>(start.mode)
  const [digits, setDigits] = useState(initial ? String(Math.round(initial.nominal)) : '')
  const [amountTouched, setAmountTouched] = useState(false)
  const [chosen, setChosen] = useState<Target | null>(start.target)
  const [account, setAccount] = useState(start.account)
  const [from, setFrom] = useState(start.from)
  const [to, setTo] = useState(start.to)
  const [date, setDate] = useState(initial?.tanggal ?? todayIso())
  const [description, setDescription] = useState(initial?.keterangan ?? '')
  const [error, setError] = useState('')
  const [rows, setRows] = useState<BatchRow[] | null>(null) // null = mode satuan
  const sheetRef = useRef<HTMLDivElement>(null)

  // Selama pengguna belum memilih sendiri, kategori ditebak dari keterangan.
  const suggested = useMemo(
    () => (mode === 'transfer' || chosen ? null : suggestTarget(description, mode, data, history)),
    [mode, chosen, description, data, history],
  )
  const target = chosen ?? suggested
  const amount = amountTouched || !initial ? Number(digits || 0) : initial.nominal

  useEffect(() => {
    sheetRef.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  function press(key: string) {
    setAmountTouched(true)
    setError('')
    setDigits(prev => {
      if (key === 'back') return prev.slice(0, -1)
      const next = (prev + key).replace(/^0+/, '')
      return next.length > MAX_DIGITS ? prev : next
    })
  }

  function changeMode(next: Mode) {
    setMode(next)
    setChosen(null)
    setError('')
    if (next !== 'transfer') setAccount(defaultAccount(next, liquid))
  }

  function pick(next: Target) {
    setChosen(sameTarget(chosen, next) ? null : next)
    setError('')
  }

  function submit() {
    const result = buildTransaction(
      mode === 'transfer' ? { mode, amount, target: null, account: from, to } : { mode, amount, target, account, to: '' },
      {
        id: initial?.id ?? newId(),
        tanggal: date,
        keterangan: description,
        sumber: initial?.sumber || 'manual',
        dibuat: initial?.dibuat ?? '',
      },
    )
    if (typeof result === 'string') return setError(result)
    if (mode !== 'transfer') save(LAST_ACCOUNT_KEY + mode, account)
    onSave(result)
  }

  // Isian satuan yang belum disimpan ikut pindah ke baris pertama, jadi tidak ada yang hilang.
  function openBatch() {
    setRows([{
      id: newId(), mode, digits, description, chosen, account: mode === 'transfer' ? from : account,
      to: mode === 'transfer' ? to : '',
    }])
    setDigits('')
    setDescription('')
    setChosen(null)
    setTo('')
    setError('')
  }

  function confirmDiscard(): boolean {
    const count = rows?.filter(r => !isBlankRow(r)).length ?? 0
    return !count || window.confirm(`Buang ${count} baris yang belum disimpan?`)
  }

  function closeBatch() {
    if (rows && confirmDiscard()) setRows(null)
  }

  function requestClose() {
    if (confirmDiscard()) onClose()
  }

  // Keyboard laptop: angka & Backspace untuk nominal, Enter untuk simpan, Esc untuk tutup.
  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') return requestClose()
    if (rows) return
    const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement
    if (inField && e.key !== 'Enter') return
    if (e.key === 'Enter' && (e.target instanceof HTMLButtonElement || e.target instanceof HTMLSelectElement)) return
    if (/^\d$/.test(e.key)) press(e.key)
    else if (e.key === 'Backspace') press('back')
    else if (e.key === 'Enter') submit()
    else return
    e.preventDefault()
  }

  const categoriesFor = (m: Mode) => data.kategori
    .filter(k => k.aktif && k.tipe === (m === 'masuk' ? 'masuk' : 'keluar'))
    .sort((a, b) => a.urutan - b.urutan)

  return (
    <div className="sheet-backdrop" onClick={e => e.target === e.currentTarget && requestClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Catat transaksi" tabIndex={-1}
        ref={sheetRef} onKeyDown={handleKeyDown}>
        <div className="sheet-header">
          <button type="button" className="btn-text" onClick={requestClose}>Batal</button>
          {initial ? <h2>Ubah transaksi</h2> : (
            <div className="segmented two" role="group" aria-label="Cara mencatat">
              <button type="button" aria-pressed={!rows} onClick={closeBatch}>Satuan</button>
              <button type="button" aria-pressed={Boolean(rows)} onClick={() => !rows && openBatch()}>Banyak</button>
            </div>
          )}
          <span className="end">
            {initial && (
              <button type="button" className="btn-text danger"
                onClick={() => window.confirm('Hapus transaksi ini?') && onDelete(initial.id)}>Hapus</button>
            )}
          </span>
        </div>

        {rows ? (
          <BatchForm data={data} history={history} rows={rows} onRowsChange={setRows} date={date} onDateChange={setDate}
            liquid={liquid} people={people} transferable={transferable} categoriesFor={categoriesFor} onSave={onSaveMany} />
        ) : (<>
        <div className="segmented" role="group" aria-label="Jenis transaksi">
          {MODES.map(m => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => changeMode(m.id)}>{m.label}</button>
          ))}
        </div>

        <div className={`amount-display${amount > 0 ? '' : ' empty'}`} aria-live="polite">
          {amountTouched || !initial ? `Rp ${formatNumber(Number(digits || 0))}` : formatRupiah(initial.nominal)}
        </div>

        {/* Akun & tanggal selalu terlihat, memakai pemilih bawaan HP supaya ringkas. */}
        <div className="meta-row">
          {mode === 'transfer' ? (
            <>
              <label className="meta-chip">
                <span className="meta-label">Dari</span>
                <select value={from} onChange={e => setFrom(e.target.value)}>
                  {transferable.map(a => <option key={a.nama} value={a.nama}>{a.nama}</option>)}
                </select>
              </label>
              <label className="meta-chip">
                <span className="meta-label">Ke</span>
                <select value={to} onChange={e => setTo(e.target.value)}>
                  <option value="">Pilih…</option>
                  {transferable.map(a => <option key={a.nama} value={a.nama}>{a.nama}</option>)}
                </select>
              </label>
            </>
          ) : (
            <label className="meta-chip">
              <span className="meta-label">{mode === 'keluar' ? 'Dari' : 'Ke'}</span>
              <select value={account} onChange={e => setAccount(e.target.value)}>
                {liquid.map(a => <option key={a.nama} value={a.nama}>{a.nama}</option>)}
              </select>
            </label>
          )}
          <DateChip value={date} onChange={setDate} />
        </div>

        <div className="sheet-body">
          <label className="field">
            <span className="visually-hidden">Keterangan</span>
            <input className="input" type="text" value={description} maxLength={200} autoComplete="off"
              placeholder="Keterangan (misal: nasi pecel)" onChange={e => setDescription(e.target.value)} />
          </label>

          {mode !== 'transfer' && (
            <>
              <div className="section-label">
                Kategori
                {!chosen && suggested && <span className="hint">✨ ditebak dari keterangan</span>}
              </div>
              <div className="chips">
                {categoriesFor(mode).map(k => {
                  const t: Target = { kind: 'kategori', nama: k.nama }
                  return (
                    <button key={k.nama} type="button" className="chip" aria-pressed={sameTarget(target, t)} onClick={() => pick(t)}>
                      <span aria-hidden="true">{k.ikon}</span>{k.nama}
                    </button>
                  )
                })}
              </div>
              {people.length > 0 && (
                <>
                  <div className="section-label">
                    {mode === 'keluar' ? 'Bayarin / pinjamkan ke' : 'Terima dari (bayar utang / pinjaman)'}
                  </div>
                  <div className="chips">
                    {people.map(p => {
                      const t: Target = { kind: 'orang', nama: p.nama }
                      return (
                        <button key={p.nama} type="button" className="chip" aria-pressed={sameTarget(target, t)} onClick={() => pick(t)}>
                          <span aria-hidden="true">👤</span>{p.nama}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </>
          )}
          {mode === 'transfer' && (
            <p className="note">Transfer antar akunmu sendiri (top up e-wallet, tarik tunai, setor ke Bibit) tidak dihitung sebagai pengeluaran.</p>
          )}
          {error && <p className="note error" role="alert">{error}</p>}
        </div>

        <div className="keypad">
          {KEYS.map(key => (
            <button key={key} type="button" onClick={() => press(key)} aria-label={key === 'back' ? 'Hapus angka' : key}>
              {key === 'back' ? '⌫' : key}
            </button>
          ))}
        </div>
        <div className="sheet-footer">
          <button type="button" className="btn primary block" onClick={submit}>Simpan</button>
        </div>
        </>)}
      </div>
    </div>
  )
}
