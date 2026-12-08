# 📑 SimpanIn — Mobile Bookmark & Link Manager

> *"Simpan sekali. Temukan kapan saja."*  
> **Final Project — Pemrograman Berbasis Platform (PBP)**  
> Dibangun dengan **Expo SDK 58**, **React Native 0.88**, **React 19**, **TypeScript 6**, **Zustand 5**, **Supabase**, dan **Neobrutalism Design System**.

---

## 🌟 Ringkasan Proyek

Banyak tautan penting—mulai dari resep di **Instagram Reels**, referensi wisata di **TikTok**, utas opini di **Threads / X**, repositori **GitHub**, hingga artikel panjang di browser—sering berakhir tercecer atau terlupakan di berbagai aplikasi (*bookmark hoarding*).

**SimpanIn** adalah pusat simpanan tautan (*all-in-one link hub*) berarsitektur **Local-First dengan Optional Cloud Sync**, dirancang dengan gaya visual **Neobrutalisme** yang taktil, dukungan **Mode Terang & Mode Gelap**, serta alur simpan dan tinjau yang cepat tanpa hambatan.

---

## ✨ Fitur Utama

### 1. 🚀 Native Share Target, Clipboard Auto-Detect & Simpan Cepat
- **System Share Sheet Receiver (`expo-share-intent`)**: Terima tautan langsung dari aksi *Bagikan / Share* di aplikasi lain (Instagram, TikTok, Threads, X, YouTube, browser).
- **Deteksi Papan Klip Otomatis**: Hook `useIncomingShare` memeriksa URL di clipboard secara aman (Android, iOS, dan Web Secure Context dengan penanganan izin Chrome/peramban) dan memunculkan banner simpan cepat di Beranda.
- **Alur Tambah Link Baru (`SaveLinkSheet`)**:
  - Ekstraksi metadata otomatis (`fetchUrlMetadata`) dengan pembersihan *tracking parameter*, dekode HTML/JSON-LD, dan pemulihan format paragraf caption media sosial.
  - Kartu pratinjau terpadu dengan edit judul *inline*.
  - Deteksi tautan duplikat kanonik (`findDuplicateItemByUrl`) dan deteksi tanggal tenggat otomatis dari teks tautan.
  - *Progressive disclosure action pills*: `Sematkan`, `Tag`, `Catatan`, dan `Ingatkan`.

### 2. 🗂️ Struktur Direktori Koleksi, Manila Card & Multi-Select
- **Hierarki 2 Tingkat yang Jelas**: Koleksi utama (termasuk koleksi sistem **`Utama`**) dan subkoleksi 1 tingkat, dipilih lewat **`CollectionDirectoryPicker`** bergaya pohon direktori (`├─` / `└─`) dan *breadcrumb*.
- **Manila Folder Card**: Kartu folder bergaya map manila dengan 16 pilihan warna Neobrutalist, 24 ikon, badge tautan baru, dan ringkasan subkoleksi.
- **Layar Koleksi Modern**:
  - Pencarian *in-folder*, chip filter cepat (`Semua`, `Baru`, `Disematkan`, `Tenggat`), sortir (`Terbaru`, `Terlama`, `Nama A–Z`), dan toggle **Grid / Daftar**.
  - **Mode Pilih Banyak (*Multi-Select*)** untuk memindahkan koleksi, mengelola tag massal, atau menghapus beberapa tautan sekaligus.
  - **Speed-Dial FAB (`HomeSpeedDialFab`)** yang seragam di Beranda dan halaman Koleksi untuk membuka Kalender atau menyimpan tautan baru.

### 3. 📅 Kalender Arsip & Pengingat Tenggat Cerdas
- **Preset Pengingat 1-Tap & Kalender Penuh**: Pasang pengingat lewat preset inline (`Besok`, `Akhir pekan`, `3 hari lagi`) atau pilih tanggal spesifik di `DeadlinePickerSheet` dengan opsi waktu notifikasi **`H-3`**, **`H-1`**, **`Hari H`**, maupun waktu kustom.
- **Halaman Kalender & Tenggat (`app/calendar.tsx`)**: Kalender interaktif, badge pengingat mendesak pada FAB, dan daftar tautan per tanggal.
- **Notifikasi Lokal OS (`expo-notifications`)**: Penjadwalan notifikasi tenggat dan pengingat tinjau santai otomatis, termasuk pembatalan dan penjadwalan ulang otomatis saat data diubah, disinkronkan, atau dipulihkan lewat *Undo*.

### 4. 🎯 Mode Fokus (*Segmented Swipe Review*)
- Antarmuka tinjau bebas distraksi dengan tumpukan kartu interaktif (*swipe kiri/kanan*), bilah progres tersegmentasi, tombol buka link cepat, serta perayaan konfeti + ringkasan sesi saat semua tautan selesai ditinjau.

### 5. 🔍 Pencarian Global & Kartu Statistik "PUSTAKAMU"
- Pencarian lintas judul, URL, deskripsi, catatan, dan tag di `app/search.tsx`.
- Kartu ringkasan **PUSTAKAMU** dengan 4 tab interaktif (`Koleksi`, `Simpanan`, `Disematkan`, `Tag`) dan indikator tab bergeser animatif (*sliding indicator*).

### 6. ☁️ Autentikasi, Isolasi Akun & Sinkronisasi Cloud Opsional (Supabase)
- Tetap dapat dipakai **100% lokal tanpa akun**, atau login untuk menyinkronkan koleksi & tautan lintas perangkat (`supabaseSync.ts`, `cloudSyncCoordinator.ts`).
- **Metode Auth (`app/auth.tsx`)**: Email + kata sandi (dengan verifikasi OTP & batas percobaan), **Lanjut dengan Google (OAuth via `expo-web-browser`)**, serta alur **Lupa Kata Sandi / Recovery**.
- **Isolasi Workspace & Sinkronisasi Tangguh**:
  - Pemisahan kepemilikan workspace lokal per akun & project (`resolveAuthWorkspaceAction`), serta pembersihan workspace lokal yang aman saat keluar akun.
  - Sinkronisasi berbasis *timestamp* (`updatedAt`) dan *tombstone* penghapusan (`deletedCollections`, `deletedItems`) beserta antrean mutasi offline (`pendingSyncQueue`).
  - Cache thumbnail lokal (`thumbnailCache.ts`) dan mirroring thumbnail CDN media sosial ke Supabase Storage (`thumbnailStorage.ts`).

### 7. 💾 Cadangan JSON, Toast Undo, Aksesibilitas & Pemulihan Error
- **Cadangan & Pemulihan (`backupManager.ts`, `backupMerge.ts`)**: Ekspor dan impor `.json` lintas Mobile & Web dengan pilihan mode **Gabung (*Merge*)** atau **Timpa (*Replace*)**.
- **`NeoToast` Global**: Umpan balik instan non-blokir dengan aksi **Urungkan (*Undo*)** saat menghapus tautan/koleksi, ditambah berbagi tautan via Share Sheet OS (`Share.share`) maupun papan klip Web.
- **`NeoErrorBoundary`**, dukungan **Mode Gelap (`darkMode`)**, atribut aksesibilitas (*screen reader* labels, roles, states), dan proteksi *font scaling*.

---

## 🏗️ Arsitektur & Tech Stack

```
┌──────────────────────────────────────────────────────────────────────┐
│                         SimpanIn (Expo SDK 58)                       │
├──────────────────────────────────────────────────────────────────────┤
│  UI & Navigation Layer                                               │
│  - Expo Router (~58.0.34) · File-based routing & +api routes         │
│  - Komponen Neobrutalist kustom, Reanimated / Animated, Gesture      │
│  - QuickActionModalsHost, NeoToast, NeoErrorBoundary, Theme Light/Dark│
├──────────────────────────────────────────────────────────────────────┤
│  State, Persistence & Domain Logic                                   │
│  - Zustand v5 (useSimpanInStore, useToastStore) + AsyncStorage       │
│  - demoSeedData & storePersistence (self-healing rehydration)        │
│  - Modular utils: urlUtils, textCleaners, metadataParser,            │
│    collectionHierarchy, deadlineNumberDetector, syncMerge, backupMerge│
├──────────────────────────────────────────────────────────────────────┤
│  Cloud, Backend Routes & Native Device Integrations                  │
│  - Supabase Auth + PostgreSQL + Storage (opsional, sync queue)       │
│  - Expo Router API routes (/api/metadata, /api/thumbnail + SSRF guard)│
│  - Share Intent, Clipboard, Notifications, FileSystem, WebBrowser     │
└──────────────────────────────────────────────────────────────────────┘
```

| Komponen | Teknologi / Versi |
| :--- | :--- |
| **Framework** | Expo `~58.1.1` / React Native `0.88.1` / React `19.3.0` |
| **Routing & API** | `expo-router ~58.0.34` (`apiRoutes: true`) |
| **Bahasa** | TypeScript `~6.0.3` (`strict` mode) |
| **State & Storage** | Zustand `^5.1.0` + `@react-native-async-storage/async-storage 2.2.0` |
| **Backend / Auth Opsional** | `@supabase/supabase-js ^2.119.2`, `expo-web-browser ~58.1.0` |
| **Native Capabilities** | `expo-share-intent`, `expo-clipboard`, `expo-notifications`, `expo-file-system`, `expo-document-picker`, `expo-sharing`, `expo-haptics`, `react-native-gesture-handler`, `react-native-reanimated` |
| **Testing** | TypeScript compiler (`tsconfig.test.json`) + Node built-in test runner (`node --test`) |

---

## 📁 Struktur Direktori

```text
PBP-Final-Project/
├── app/
│   ├── _layout.tsx                     # Root Stack, Theme wrapper, NeoToast, & ErrorBoundary
│   ├── index.tsx                       # Splash screen, OAuth/Recovery & rute awal
│   ├── onboarding.tsx                  # Tur onboarding interaktif 8 langkah
│   ├── auth.tsx                        # Masuk, Daftar OTP, Google OAuth & Reset Sandi
│   ├── home.tsx                        # Beranda (Manila Grid, Clipboard Banner, Quick Save)
│   ├── search.tsx                      # PUSTAKAMU & Pencarian Global
│   ├── focus.tsx                       # Mode Fokus (Swipe Deck & Konfeti Selesai)
│   ├── calendar.tsx                    # Kalender Arsip & Pengingat Tenggat
│   ├── api/
│   │   ├── metadata+api.ts             # Server endpoint ekstraksi metadata tautan
│   │   └── thumbnail+api.ts            # Server proxy gambar thumbnail + SSRF guard
│   ├── collection/
│   │   └── [id].tsx                    # Detail Koleksi, Filter, Grid/List, & Multi-Select
│   ├── link/
│   │   └── [id].tsx                    # Detail Tautan, Editor Inline, Tag, & Tenggat
│   └── settings/
│       ├── index.tsx                   # Pengaturan Umum, Akun, Tema, Demo & Reset
│       ├── cloud-sync.tsx              # Status & Kontrol Sinkronisasi Cloud
│       ├── backup.tsx                  # Ekspor & Impor Cadangan JSON
│       └── guide.tsx                   # Panduan Interaktif Simpan Tautan
├── src/
│   ├── components/
│   │   ├── calendar/                   # Komponen Kalender & Media Arsip
│   │   ├── collection/                 # Empty state & menu koleksi
│   │   ├── home/                       # Clipboard Banner & HomeSpeedDialFab
│   │   ├── link/                       # Grid aksi tautan & seksi tenggat
│   │   ├── onboarding/                 # Langkah demo, fokus & ilustrasi onboarding
│   │   ├── shared/                     # QuickActionModalsHost (modal bersama antar layar)
│   │   ├── sheets/                     # SaveLinkSheet, CollectionDirectoryPicker, dll.
│   │   └── ui/                         # Komponen Neobrutalist (NeoCard, NeoToast, ErrorBoundary, dll.)
│   ├── constants/
│   │   └── theme.ts                    # Token Light/Dark, 16 warna, 24 ikon, Web reset
│   ├── hooks/
│   │   └── useIncomingShare.ts         # Listener Share Intent & Clipboard
│   ├── lib/
│   │   └── supabase.ts                 # Inisialisasi client Supabase (SSR-safe)
│   ├── services/
│   │   ├── cloudSyncCoordinator.ts     # Lifecycle sync, queue retry, & thumbnail mirroring
│   │   ├── supabaseSync.ts             # Auth, OAuth, recovery & CRUD Supabase
│   │   └── thumbnailStorage.ts         # Upload/mirroring thumbnail ke Supabase Storage
│   ├── store/
│   │   ├── demoSeedData.ts             # Data sampel mode demo
│   │   ├── storePersistence.ts         # Adapter AsyncStorage & sanitasi rehidrasi
│   │   ├── useSimpanInStore.ts         # Store utama koleksi, tautan, & antrean sync
│   │   └── useToastStore.ts            # State global NeoToast
│   ├── types/
│   │   └── models.ts                   # Interface TypeScript inti
│   └── utils/
│       ├── __tests__/                  # 8 suite unit test (98 test)
│       ├── backupManager.ts            # Ekspor & picker file cadangan
│       ├── backupMerge.ts              # Logika merge/replace cadangan JSON
│       ├── collectionHierarchy.ts      # Validasi 2-level & pembuat tree direktori
│       ├── deadlineNumberDetector.ts   # Deteksi tanggal cerdas & preset pengingat cepat
│       ├── errors.ts                   # Helper pembacaan error unknown secara aman
│       ├── feedbackActions.ts          # Hapus dengan Undo toast & penjadwalan ulang notif
│       ├── linkActions.ts              # Share Sheet native & pembuka tautan eksternal
│       ├── metadataParser.ts           # Fetcher metadata jaringan & barrel export
│       ├── navigation.ts               # Helper safeBack ber-type aman
│       ├── notificationManager.ts      # Wrapper expo-notifications
│       ├── reminderPlanner.ts          # Perencana jadwal notifikasi tenggat mendatang
│       ├── syncMerge.ts                # Merge tombstone, auth workspace action, recovery URL
│       ├── textCleaners.ts             # Dekoder HTML, social wrapper, & formatter caption
│       ├── thumbnailCache.ts           # Cache gambar lokal di perangkat
│       ├── thumbnailUrl.ts             # Hashing key & validasi domain CDN volatile
│       └── urlUtils.ts                 # Normalisasi URL, deteksi platform, & guard SSRF
├── supabase/
│   └── schema.sql                      # Skema tabel collections, saved_items, & storage policy
├── assets/                             # Ikon aplikasi, maskot, & gambar onboarding
├── .env.example                        # Template environment Supabase
├── app.json                            # Konfigurasi Expo & Android Intent Filters
├── tsconfig.json                       # Konfigurasi TypeScript utama
├── tsconfig.test.json                  # Konfigurasi kompilasi unit test
└── package.json                        # Dependensi & npm scripts
```

---

## 🚀 Panduan Menjalankan Aplikasi

### 1. Prasyarat
- [Node.js](https://nodejs.org/) v20 LTS atau v22+.
- Aplikasi **Expo Go** (atau development build Android/iOS) dan/atau browser modern untuk menjalankan target Web.

### 2. Instalasi Dependensi
```bash
npm install
```

### 3. Konfigurasi Cloud Sync (Opsional)
Aplikasi tetap berjalan penuh secara **lokal (offline-first)** tanpa konfigurasi `.env`. Jika ingin mengaktifkan fitur **Akun, Google OAuth, dan Cloud Sync Supabase**:
1. Salin `.env.example` menjadi `.env`:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key-anda>
   ```
2. Jalankan skrip SQL di [supabase/schema.sql](supabase/schema.sql) pada **SQL Editor** di dashboard Supabase Anda.

### 4. Menjalankan Aplikasi
```bash
# Development server (Android / iOS / Web menu)
npm start

# Langsung ke target tertentu
npm run android
npm run ios
npm run web
```

---

## 🧪 Pengujian & Pemeriksaan Kualitas

```bash
# Menjalankan seluruh unit test (8 suite / 98 test)
npm test

# Pemeriksaan tipe TypeScript ketat lintas seluruh proyek
npx tsc --noEmit
```

Cakupan unit test di `src/utils/__tests__/` meliputi:
- `backupMerge.test.ts` — parsing JSON cadangan, strategi *Merge* vs *Replace*, tombstone, dan pembersihan ID notifikasi asing.
- `collectionHierarchy.test.ts` — validasi parent 2 tingkat, proteksi siklus, *breadcrumb*, dan pengurutan pohon direktori koleksi.
- `deadlineNumberDetector.test.ts` — deteksi tanggal dari teks bahasa Indonesia/angka, status tenggat, perhitungan pengingat, dan preset cepat.
- `errors.test.ts` — ekstraksi aman pesan & kode error bertipe `unknown`.
- `metadataParser.test.ts` — ekstraksi URL, deteksi platform, dekode entitas, kanonikalisasi duplikat, dan proteksi SSRF (IPv4/IPv6/numeric IP).
- `reminderPlanner.test.ts` — pemilihan pengingat mendatang yang perlu dijadwalkan ulang.
- `syncMerge.test.ts` — resolusi konflik `updatedAt` & tombstone, aturan *cooldown* sinkronisasi, isolasi workspace per akun, serta parsing URL recovery.
- `thumbnailUrl.test.ts` — hashing kunci cache, pemetaan MIME/ekstensi, dan deteksi CDN *volatile*.

---

## 📱 Skenario Demo Presentasi

1. **Onboarding 8 Langkah**: Jelajahi tur interaktif SimpanIn hingga masuk ke Beranda.
2. **Muat Data Demo**: Buka *Pengaturan → Muat Data Sampel Demo* (atau tombol di Beranda) untuk mengisi koleksi contoh beserta tautan bertenggat dan subkoleksi.
3. **Tambah Link & Struktur Direktori**: Ketuk tombol **`+`** → **Simpan Tautan**, tempel URL, amati pratinjau otomatis + deteksi tanggal, pilih koleksi utama/subkoleksi dari daftar pohon direktori, lalu coba action pill `Sematkan`, `Tag`, `Catatan`, dan `Ingatkan` (`Besok` / `Akhir pekan`).
4. **Koleksi & Multi-Select**: Buka salah satu koleksi, coba chip filter cepat, toggle Grid/Daftar, serta mode **Pilih** untuk pindah koleksi atau edit tag massal, lalu hapus salah satu item dan uji tombol **Urungkan** pada `NeoToast`.
5. **Mode Fokus & Kalender**: Buka **Mode Fokus** dari banner Beranda atau menu koleksi untuk menggeser kartu satu per satu hingga layar perayaan, lalu cek jadwal tenggat di **Kalender & Tenggat**.
6. **Cadangan & Cloud Sync**: Uji ekspor/impor `.json` di *Pengaturan → Cadangan & Pemulihan*, atau login menggunakan Email/Google di *Pengaturan → Akun / Sinkronisasi Cloud*.

---

## 👨‍💻 Lisensi
Proyek Akhir Pemrograman Berbasis Platform (PBP) — **MIT License**.
