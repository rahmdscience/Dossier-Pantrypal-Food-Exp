
# Dossier Pantrypal: Food Exp

# 📁 DOSSIER: PANTRYPAL

> **Sistem pelacak kadaluarsa bahan makanan** dengan estetika Neo-Brutalism / retro dossier. Dibangun murni dengan HTML, CSS, dan JavaScript — tanpa framework, tanpa backend, semua data tersimpan lokal di browser.

---

## 🗂️ Struktur File

```
pantrypal/
├── index.html    # Struktur antarmuka (HTML)
├── style.css     # Tampilan Neo-Brutalism & retro (CSS)
└── script.js     # Seluruh logika aplikasi (JavaScript)
```

---

## ✨ Fitur

| Fitur | Keterangan |
|---|---|
| **Tambah / Edit / Hapus Item** | Formulir lengkap dengan nama, merek, jumlah, satuan, dan tanggal kadaluarsa |
| **Dasbor** | Ringkasan total entitas, item kritis (≤7 hari), dan item sudah kadaluarsa |
| **Daftar Arsip** | Tampilan list dengan pencarian dan pengurutan (expiry, nama, tanggal masuk) |
| **Zona Penyimpanan** | Visualisasi lokasi item: Pintu Kulkas, Rak Atas, Freezer, Pantry |
| **Log Waktu (Kalender)** | Kalender bulanan menampilkan deadline kadaluarsa tiap item |
| **Rekapitulasi** | Statistik konsumsi vs pembuangan, serta daftar item paling sering terbuang |
| **Scan Barcode** | Pemindaian barcode via kamera menggunakan ZXing |
| **OCR Tanggal** | Upload foto kemasan untuk deteksi otomatis tanggal kadaluarsa via Tesseract.js |
| **Ekspor / Impor** | Export data ke JSON, CSV, atau ICS (kalender). Import dari JSON |
| **Notifikasi Browser** | Pengingat otomatis untuk item yang akan kadaluarsa dalam 7 hari |
| **Sound Effects** | Efek suara retro via Tone.js (bisa di-mute) |
| **Responsif** | Mendukung tampilan mobile dan desktop |

---

## 🚀 Cara Menjalankan

Tidak perlu instalasi apapun. Cukup:

1. Pastikan ketiga file (`index.html`, `style.css`, `script.js`) berada dalam **satu folder yang sama**.
2. Buka `index.html` langsung di browser modern (Chrome, Edge, Firefox).

```
pantrypal/
├── index.html  ← buka file ini
├── style.css
└── script.js
```

> **Catatan:** Beberapa fitur (kamera/OCR/notifikasi) memerlukan akses melalui `localhost` atau HTTPS karena keterbatasan keamanan browser. Disarankan menggunakan ekstensi seperti **Live Server** di VS Code, atau server lokal sederhana:
> ```bash
> # Python
> python -m http.server 8000
>
> # Node.js (npx)
> npx serve .
> ```

---

## 🛠️ Teknologi yang Digunakan

| Library | Versi | Fungsi |
|---|---|---|
| [Tailwind CSS](https://tailwindcss.com) | CDN | Utility-first styling |
| [idb](https://github.com/jakearchibald/idb) | 7 | Wrapper IndexedDB untuk penyimpanan lokal |
| [Day.js](https://day.js.org) | 1 | Manipulasi & format tanggal |
| [ZXing](https://github.com/zxing-js/library) | 0.20.0 | Scan barcode via kamera |
| [Tesseract.js](https://tesseract.projectnaptha.com) | 5 | OCR deteksi tanggal dari gambar |
| [Tone.js](https://tonejs.github.io) | 14.7.77 | Efek suara sintetis |
| [Font Awesome](https://fontawesome.com) | 6.4.0 | Ikon antarmuka |
| [Google Fonts](https://fonts.google.com) | — | Courier Prime & Crimson Text |

---

## 💾 Penyimpanan Data

Semua data disimpan secara **lokal di browser** menggunakan **IndexedDB** — tidak ada server, tidak ada cloud, tidak ada akun.

Terdapat dua object store:

- **`items`** — Data item aktif yang sedang dilacak
- **`history`** — Riwayat item yang sudah dikonsumsi (`consumed`) atau dibuang (`disposed`)

Karena data tersimpan di browser, **membersihkan cache/storage browser akan menghapus semua data**. Gunakan fitur **Ekspor JSON** secara rutin sebagai backup.

---

## 📤 Ekspor & Impor Data

Akses melalui tombol ⚙️ (Settings) di pojok kanan atas:

- **Ekspor JSON** — Backup lengkap semua item aktif
- **Ekspor CSV** — Format spreadsheet untuk dibuka di Excel / Google Sheets
- **Ekspor Kalender (.ics)** — Import deadline ke Google Calendar, Apple Calendar, dll.
- **Impor JSON** — Pulihkan data dari file backup `.json`

---

## 🎨 Desain

Menggunakan estetika **Neo-Brutalism** dengan sentuhan **retro dossier / classified document**:

- Palet warna: `paper (#f4f1ea)`, `ink (#1a1a1a)`, `stamp (#9e2a2b)`, `moss (#386641)`, `mustard (#b87333)`
- Font: **Courier Prime** (typewriter) untuk UI, **Crimson Text** (serif) untuk konten
- Border tebal, drop shadow kotak, tanpa border-radius — khas Neo-Brutalism
- Background pola titik-titik ala kertas arsip

---

## 👤 Author

**RAHMAD_SAINS** — `[ AUTHORIZED PERSONNEL ONLY ]`
