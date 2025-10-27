# Sistem Monitoring Smart Farmer (v2)

Selamat datang di versi kedua Sistem Monitoring Smart Farmer! Proyek ini menggunakan arsitektur dua aplikasi untuk stabilitas dan fleksibilitas yang lebih baik.

1.  **`arduino-port`**: Server "mesin" yang tugasnya hanya berkomunikasi dengan Arduino.
2.  **`websitemonitoring`**: Aplikasi web utama (UI) tempat Anda melihat data dan mengirim perintah.

## Fitur Unggulan

-   **Tema Terang/Gelap Otomatis**: Tema website akan berubah secara otomatis berdasarkan data dari sensor cahaya Anda!
-   **Diagram Real-Time**: Menampilkan data suhu dan gas dalam bentuk diagram garis yang diperbarui secara langsung dengan warna yang lebih menarik.
-   **Alur Koneksi yang Jelas**: Login, pilih port Arduino yang tersedia, baru masuk ke dashboard. Dashboard tidak bisa diakses sebelum Arduino terhubung.
-   **Desain Fokus**: Dashboard didesain tanpa navbar agar Anda bisa lebih fokus pada data monitoring.
-   **Autentikasi Pengguna**: Login menggunakan kredensial dari file `users.json`.

## Project Structure

```
websitemonitoring/
├── app.js
├── logger.js
├── package.json
├── README.md
├── users.json
├── arduino-port/
│   ├── index.js
│   └── package.json
├── public/
│   ├── css/
│   │   ├── input.css
│   │   └── style.css
│   └── js/
│       └── main.js
└── views/
    ├── connecting.ejs
    ├── dashboard.ejs
    ├── login.ejs
    ├── monitoring-owner.ejs
    ├── monitoring-worker.ejs
    └── select_port.ejs
```

## Prasyarat

-   **Node.js** (versi LTS direkomendasikan)
-   **npm** (Node Package Manager)
-   **Arduino IDE**

## Instruksi Setup

### 1. Setup Kode Arduino

Pastikan sketch Arduino Anda diatur untuk:

-   **Mengirim Data Sensor**: Mengirim data melalui serial (baud 9600) dengan format `temp:XX,gas:YY,light:Z`.
    -   `XX`: Nilai suhu
    -   `YY`: Nilai gas
    -   `Z`: Status cahaya (`1` untuk terang, `0` untuk gelap).
    -   **Contoh:** `temp:25.3,gas:50,light:1`

-   **Menerima Perintah**: Mendengarkan perintah string seperti `feed_chicken` dan `water_cow`.

### 2. Menjalankan Aplikasi

Anda perlu menjalankan **dua terminal** secara bersamaan.

**Di Terminal 1 (Server Arduino):**

1.  Buka direktori `arduino-port`:
    ```bash
    cd arduino-port
    ```
2.  Instal dependensi (hanya perlu sekali):
    ```bash
    npm install
    ```
3.  Jalankan server:
    ```bash
    node index.js
    ```
    *Biarkan terminal ini tetap berjalan. Terminal ini akan menunggu perintah dari aplikasi web.*

**Di Terminal 2 (Aplikasi Web):**

1.  Buka direktori `websitemonitoring`:
    ```bash
    cd websitemonitoring
    ```
2.  Instal dependensi (hanya perlu sekali):
    ```bash
    npm install
    ```
3.  Jalankan server:
    ```bash
    npm start
    ```
    *Biarkan terminal ini juga tetap berjalan.*

## Penggunaan

1.  Setelah kedua server berjalan, buka browser Anda dan kunjungi: `http://localhost:3000`
2.  **Login** menggunakan username dan password dari file `users.json`.
3.  Anda akan diminta untuk **memilih port** tempat Arduino Anda terhubung.
4.  Setelah memilih dan terhubung, Anda akan otomatis masuk ke dashboard monitoring.

## Dependencies

### Aplikasi Web (`websitemonitoring`)
-   `chart.js`: Untuk membuat diagram real-time.
-   `ejs`: Template engine untuk merender halaman HTML.
-   `express`: Framework web untuk membuat server.
-   `express-session`: Untuk manajemen sesi pengguna.
-   `pino`: Logger untuk mencatat aktivitas aplikasi.
-   `serialport`: Untuk komunikasi dengan Arduino melalui port serial.
-   `socket.io`: Untuk komunikasi real-time antara server dan klien.
-   `socket.io-client`: Klien Socket.IO untuk koneksi ke server.

### Server Arduino (`arduino-port`)
-   `serialport`: Untuk komunikasi dengan Arduino melalui port serial.
-   `socket.io`: Untuk komunikasi real-time dengan aplikasi web.

## Manajemen Pengguna

Edit file `users.json` di dalam folder `websitemonitoring` untuk menambah atau mengubah pengguna.

**⚠️ Peringatan Keamanan:** Jangan gunakan metode ini di lingkungan produksi karena kata sandi tidak di-hash.

## Copyright
© 2023 VannNirvan. All rights reserved.