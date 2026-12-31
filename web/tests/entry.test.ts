import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBatch, isBlankRow, parseAmount, type BatchRow } from '../src/lib/entry.ts'
import { buildHistory } from '../src/lib/suggest.ts'
import type { DataKeuangan } from '../src/types.ts'

const kategori = (nama: string, tipe: 'keluar' | 'masuk', kata_kunci: string[]) =>
  ({ nama, tipe, grup: '', ikon: '', budget_bulanan: null, kata_kunci, urutan: 1, aktif: true })
const akun = (nama: string, jenis: 'tunai' | 'ewallet' | 'orang') => ({ nama, jenis, saldo_awal: 0, urutan: 1, aktif: true })
const data: DataKeuangan = {
  akun: [akun('Tunai', 'tunai'), akun('GoPay', 'ewallet'), akun('Budi', 'orang')],
  kategori: [kategori('Makan', 'keluar', ['nasi']), kategori('Gaji', 'masuk', ['gaji'])],
  transaksi: [],
}
const history = buildHistory(data)
const row = (patch: Partial<BatchRow>): BatchRow =>
  ({ id: 'baris-1', mode: 'keluar', digits: '', description: '', chosen: null, account: 'Tunai', to: '', ...patch })
const build = (rows: BatchRow[]) => buildBatch(rows, '2026-12-30', data, history)

test('semua baris memakai tanggal yang sama dan kategori ditebak per jenis', () => {
  const { transactions, errors } = build([
    row({ id: 'a', digits: '15000', description: ' nasi pecel ' }),
    row({ id: 'b', mode: 'masuk', digits: '900', description: 'gaji', account: 'GoPay' }),
  ])
  assert.equal(errors.size, 0)
  assert.deepEqual(transactions.map(t => [t.id, t.tanggal, t.tipe, t.nominal, t.akun, t.kategori, t.keterangan]), [
    ['a', '2026-12-30', 'keluar', 15000, 'Tunai', 'Makan', 'nasi pecel'],
    ['b', '2026-12-30', 'masuk', 900, 'GoPay', 'Gaji', 'gaji'],
  ])
})

test('transfer dan orang menjadi transfer dengan arah yang benar', () => {
  const orang = { kind: 'orang', nama: 'Budi' } as const
  const { transactions } = build([
    row({ id: 'a', mode: 'transfer', digits: '1', to: 'GoPay' }),
    row({ id: 'b', digits: '1', chosen: orang }),
    row({ id: 'c', mode: 'masuk', digits: '1', chosen: orang }),
  ])
  assert.deepEqual(transactions.map(t => [t.tipe, t.akun, t.akun_tujuan, t.kategori]), [
    ['transfer', 'Tunai', 'GoPay', ''], ['transfer', 'Tunai', 'Budi', ''], ['transfer', 'Budi', 'Tunai', ''],
  ])
})

test('baris kosong diabaikan', () => {
  assert.ok(isBlankRow(row({})))
  const { transactions, errors } = build([row({ id: 'a', digits: '1', description: 'nasi' }), row({ id: 'b' })])
  assert.equal(transactions.length, 1)
  assert.equal(errors.size, 0)
})

test('satu baris belum lengkap membatalkan semuanya', () => {
  const { transactions, errors } = build([
    row({ id: 'a', digits: '1', description: 'nasi' }),
    row({ id: 'b', description: 'nasi' }),
    row({ id: 'c', digits: '1', description: 'xyz' }),
    row({ id: 'd', mode: 'transfer', digits: '1', to: 'Tunai' }),
  ])
  assert.deepEqual(transactions, [])
  assert.deepEqual([...errors.keys()], ['b', 'c', 'd'])
})

test('parseAmount menerima ketikan dan tempelan', () => {
  assert.equal(parseAmount('15.000', ''), '15000')
  assert.equal(parseAmount('Rp 15.000,00', ''), '15000')
  assert.equal(parseAmount('15,000', ''), '15000')
  assert.equal(parseAmount('007', ''), '7')
  assert.equal(parseAmount('', '5'), '')
  assert.equal(parseAmount('1234567890123', '5'), '5')
})
