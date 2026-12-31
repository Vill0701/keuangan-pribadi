# Desain: catat banyak transaksi sekaligus

**Tujuan:** mencatat beberapa transaksi pada satu tanggal dalam sekali simpan. Mode satuan tetap ada dan tetap jadi bawaan.

## Perilaku
- Lembar Catat punya pilihan **Satuan | Banyak** (tidak muncul saat mengubah transaksi lama).
- Mode Banyak: satu tanggal, lalu baris berisi keterangan, nominal, jenis (Keluar/Masuk/Transfer), kategori atau orang, dan akun.
- Kategori ditebak dari keterangan. Baris baru mengikuti jenis dan akun baris sebelumnya.
- Baris kosong diabaikan. Kalau ada baris belum lengkap, baris itu ditandai dan tidak ada yang disimpan.
- Isian satuan yang belum disimpan dipindahkan ke baris pertama saat beralih ke Banyak.
- Menutup lembar atau kembali ke Satuan saat baris sudah terisi meminta konfirmasi.
- Tiap baris menjadi transaksi biasa: bisa diubah atau dihapus sendiri, dan masuk antrean offline.

## Pendekatan
1. **Daftar baris (dipilih):** semua terlihat dan bisa diperiksa sebelum disimpan.
2. "Simpan & tambah lagi" di mode satuan: paling sederhana, tetapi tidak ada pemeriksaan menyeluruh.
3. Teks bebas: cepat, tetapi rawan salah baca.

## Batasan
- Apps Script tidak berubah: aksi `sync` sudah menerima banyak operasi.
- Tanpa dependensi baru.
