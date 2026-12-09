# TikTok Live 3-in-1 Interactive Arena

Aplikasi game interaktif real-time untuk siaran **TikTok Live** menggunakan **Node.js**, **Express**, **Socket.IO**, **HTML5 Canvas**, dan `tiktok-live-connector`. Dirancang untuk ditampilkan melalui **Browser Source** di OBS atau TikTok Live Studio dengan format layar vertikal (`9:16`).

## Mode Permainan (3-in-1)

1. **Adu Kubu (`TUG_OF_WAR`)**
   * Penonton memilih kubu lewat komentar (`1` / `MERAH` atau `2` / `BIRU`).
   * *Tap* layar dan *gift* mendorong garis energi ke arah lawan hingga salah satu kubu mencapai `100%`.
2. **Balapan Turbo (`RACE`)**
   * Tiga pembalap melaju di lintasan menuju garis finis.
   * Penonton memilih jalur (`1`, `2`, atau `3`) lewat komentar, lalu *tap* atau kirim *gift* untuk mempercepat laju pembalap pilihan mereka.
3. **Target Liar (`BOUNTY_HUNT`)**
   * Target utama bergerak aktif di arena, disertai kemunculan **Target Bonus** dan **Bom** berkala.
   * *Tap*, komentar, dan *gift* memberikan *damage* serta memicu *bonus damage* saat target khusus hancur.

## Fitur Utama

* **Sinkronisasi Real-Time:** Menghubungkan interaksi *like*, *chat*, dan *gift* dari TikTok Live ke tampilan layar secara langsung lewat Socket.IO.
* **Mode Simulasi Lokal:** Dilengkapi tombol simulasi di layar untuk menguji mekanik dan efek visual tanpa harus *live* terlebih dahulu.
* **Auto-Rotate Mode:** Dapat mengganti mode secara otomatis tiap ronde atau dipindah manual lewat panel atas.
* **Efek Visual & Audio:** Animasi kanvas, partikel percikan, *screen shake*, *mini leaderboard*, dan efek suara sintetis bawaan browser (Web Audio API).

## Cara Menjalankan

1. **Clone repository**
   ```bash
   git clone [https://github.com/Ivnzdx/tiktok-live-3in1-arena.git](https://github.com/Ivnzdx/tiktok-live-3in1-arena.git)
   cd tiktok-live-3in1-arena
