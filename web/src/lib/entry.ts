// Mengubah isian lembar "Catat" menjadi transaksi. Dipakai mode Satuan dan Banyak supaya aturannya sama.

import type { Akun, DataKeuangan, Transaksi } from '../types.ts'
import { load, newId } from './storage.ts'
import { suggestTarget, type History, type Target, type View } from './suggest.ts'

export type Mode = View | 'transfer'

export const MODES: { id: Mode; label: string }[] = [
  { id: 'keluar', label: 'Keluar' },
  { id: 'masuk', label: 'Masuk' },
  { id: 'transfer', label: 'Transfer' },
]

export const MAX_DIGITS = 12
export const LAST_ACCOUNT_KEY = 'kp.akunTerakhir.'

export interface Entry {
  mode: Mode
  amount: number
  target: Target | null // kategori atau orang; tidak dipakai untuk transfer
  account: string // akun sendiri; untuk transfer = akun asal
  to: string // akun tujuan transfer
}

type BaseFields = Pick<Transaksi, 'id' | 'tanggal' | 'keterangan' | 'sumber' | 'dibuat'>

/** Transaksi siap simpan, atau pesan kesalahan untuk ditampilkan. */
export function buildTransaction(entry: Entry, fields: BaseFields): Transaksi | string {
  const { mode, amount, target, account, to } = entry
  if (!(amount > 0)) return 'Isi nominalnya dulu'
  const base = { ...fields, keterangan: fields.keterangan.trim(), nominal: amount, diubah: '' }
  if (mode === 'transfer') {
    if (!account || !to) return 'Pilih akun asal dan tujuan'
    if (account === to) return 'Akun asal dan tujuan tidak boleh sama'
    return { ...base, tipe: 'transfer', akun: account, akun_tujuan: to, kategori: '' }
  }
  if (!target) return 'Pilih kategori atau orang'
  if (!account) return 'Pilih akun'
  if (target.kind === 'orang') {
    return mode === 'keluar'
      ? { ...base, tipe: 'transfer', akun: account, akun_tujuan: target.nama, kategori: '' }
      : { ...base, tipe: 'transfer', akun: target.nama, akun_tujuan: account, kategori: '' }
  }
  return { ...base, tipe: mode, akun: account, akun_tujuan: '', kategori: target.nama }
}

/** Akun yang terakhir dipakai untuk jenis ini, atau akun pertama. */
export function defaultAccount(mode: Mode, liquid: Akun[]): string {
  const saved = mode === 'transfer' ? '' : load<string>(LAST_ACCOUNT_KEY + mode, '')
  return liquid.some(a => a.nama === saved) ? saved : liquid[0]?.nama ?? ''
}

/** Satu baris di mode Banyak. */
export interface BatchRow {
  id: string
  mode: Mode
  digits: string
  description: string
  chosen: Target | null // null = ikuti tebakan
  account: string
  to: string
}

/** Baris baru mengikuti jenis dan akun baris sebelumnya. */
export function newRow(previous: Pick<BatchRow, 'mode' | 'account'>): BatchRow {
  return { id: newId(), mode: previous.mode, account: previous.account, digits: '', description: '', chosen: null, to: '' }
}

export function isBlankRow(row: BatchRow): boolean {
  return !row.digits && !row.description.trim() && !row.chosen && !row.to
}

export function rowTarget(row: BatchRow, data: DataKeuangan, history: History): Target | null {
  if (row.mode === 'transfer') return null
  return row.chosen ?? suggestTarget(row.description, row.mode, data, history)
}

/** Semua atau tidak sama sekali: kalau ada baris yang salah, `transactions` kosong. */
export function buildBatch(rows: BatchRow[], tanggal: string, data: DataKeuangan, history: History) {
  const transactions: Transaksi[] = []
  const errors = new Map<string, string>()
  for (const row of rows) {
    if (isBlankRow(row)) continue
    const result = buildTransaction(
      { mode: row.mode, amount: Number(row.digits), target: rowTarget(row, data, history), account: row.account, to: row.to },
      { id: row.id, tanggal, keterangan: row.description, sumber: 'manual', dibuat: '' },
    )
    if (typeof result === 'string') errors.set(row.id, result)
    else transactions.push(result)
  }
  return { transactions: errors.size ? [] : transactions, errors }
}

/** Teks isian → digit saja. Sen di belakang koma ("15.000,00") dibuang; terlalu panjang → nilai lama. */
export function parseAmount(text: string, previous: string): string {
  const digits = text.replace(/,\d{0,2}$/, '').replace(/\D/g, '').replace(/^0+/, '')
  return digits.length > MAX_DIGITS ? previous : digits
}
