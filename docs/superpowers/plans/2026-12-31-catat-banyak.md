# Rencana: catat banyak transaksi sekaligus

**Spec:** `docs/superpowers/specs/2026-12-31-catat-banyak-design.md`

- [x] `web/src/lib/entry.ts`: `buildTransaction` (validasi bersama untuk Satuan dan Banyak), `buildBatch`, `isBlankRow`, `parseAmount`. Tes: `web/tests/entry.test.ts`.
- [x] `web/src/store.ts`: `saveTransactions(list)`, satu perubahan state untuk semua baris. Tes: `web/tests/store.test.ts`.
- [x] `web/src/components/DateChip.tsx` (dipisah dari `AddSheet`) dan `BatchForm.tsx`; `AddSheet` mendapat pilihan Satuan/Banyak.
- [x] README, lint, build, dan pemeriksaan di browser ukuran HP.

**Kasus yang perlu dijaga:** nominal tempelan `Rp 15.000,00`; satu baris salah tidak boleh menyimpan sebagian; akun investasi tidak terbawa saat jenis diganti dari Transfer; draf satuan tidak hilang saat pindah mode.
