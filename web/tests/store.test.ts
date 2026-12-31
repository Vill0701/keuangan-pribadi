import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Transaksi } from '../src/types.ts'

// localStorage sederhana supaya hasil simpan bisa diperiksa; harus ada sebelum store dimuat.
const storage = new Map<string, string>()
const globals = globalThis as unknown as Record<string, unknown>
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  },
})
globals.window = { setTimeout: () => 0, clearTimeout: () => {} }
const { resetLocal, saveTransactions, startDemo } = await import('../src/store.ts')

const tx = (id: string, nominal = 1): Transaksi => ({
  id, nominal, tanggal: '2026-12-30', tipe: 'keluar', akun: 'Tunai', akun_tujuan: '', kategori: 'Makan',
  keterangan: '', sumber: 'manual', dibuat: '', diubah: '',
})
const read = (key: string) => JSON.parse(storage.get(key) ?? 'null')

test('saveTransactions memasukkan semua baris ke antrean, id sama diganti', () => {
  resetLocal()
  saveTransactions([tx('a'), tx('b')])
  saveTransactions([tx('a', 9)])
  const queue = read('kp.antrean') as { op: string; tx: Transaksi }[]
  assert.deepEqual(queue.map(o => [o.op, o.tx.id, o.tx.nominal]), [['upsert', 'b', 1], ['upsert', 'a', 9]])
  assert.ok(queue.every(o => o.tx.dibuat))
})

test('mode demo menyimpan semua baris langsung', () => {
  startDemo()
  const before = read('kp.server').transaksi.length
  saveTransactions([tx('a'), tx('b')])
  assert.equal(read('kp.server').transaksi.length, before + 2)
})
