import { Collection, SavedItem } from "../types/models";

/**
 * Generates sample collections and items for Demo / presentation mode.
 */
export function buildDemoSeedData(
  now: number,
  systemCollection: Collection
): { collections: Collection[]; items: SavedItem[] } {
  const collections: Collection[] = [
    { ...systemCollection, updatedAt: systemCollection.createdAt },
    {
      id: "col_resep",
      name: "Resep Lezat",
      color: "#ED7847",
      icon: "utensils",
      isSystem: false,
      parentId: null,
      createdAt: now - 3600000 * 24 * 3,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: "col_resep_dessert",
      name: "Dessert & Pastry",
      color: "#FFE7A3",
      icon: "sparkles",
      isSystem: false,
      parentId: "col_resep",
      createdAt: now - 3600000 * 24 * 2,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: "col_rumah",
      name: "Ide Rumah & Interior",
      color: "#9CD7BE",
      icon: "home",
      isSystem: false,
      parentId: null,
      createdAt: now - 3600000 * 24 * 4,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: "col_liburan",
      name: "Rencana Liburan",
      color: "#E7A997",
      icon: "plane",
      isSystem: false,
      parentId: null,
      createdAt: now - 3600000 * 24 * 5,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const items: SavedItem[] = [
    {
      id: "item_demo_1",
      url: "https://vt.tiktok.com/ZSpAvdyTJ",
      title:
        "Recommended hotel Semarang arah/wilayah Pemuda ada Hotel Louis Kienne Pemuda salah satu hotel yang lokasinya sangat strategis, dekat Bandara...",
      description:
        "Recommended hotel Semarang arah/wilayah Pemuda ada Hotel Louis Kienne Pemuda salah satu hotel yang lokasinya sangat strategis, dekat Bandara dan pusat kota Semarang.\n\nFasilitas lengkap:\n- Rooftop infinity pool dengan pemandangan kota\n- Gym modern & sauna\n- Sarapan prasmanan lezat\n\n#semarang #hotelsemarang #rekomendasihotel #liburan",
      source: "TikTok",
      author: "Alippp | Hotel & Wisata",
      collectionId: "col_liburan",
      isPinned: true,
      isReviewed: false,
      tags: ["liburan", "semarang", "hotel", "wisata"],
      notes: "Lokasi di Jalan Pemuda, dekat Simpang Lima dan Paragon Mall.",
      createdAt: now - 3600000 * 2,
      updatedAt: now,
      deletedAt: null,
      image:
        "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800",
    },
    {
      id: "item_demo_2",
      url: "https://vt.tiktok.com/ZSpAvdyTK",
      title: "Rekomendasi 15 Wisata Populer di Semarang yang Wajib Dikunjungi",
      description:
        "Daftar 15 tempat wisata terbaik di Semarang:\n1. Lawang Sewu\n2. Kota Lama Semarang\n3. Sam Poo Kong\n4. Umbul Sidomukti\n5. Dusun Semilir\n\nTips perjalanan:\n- Berkunjung saat sore hari untuk pencahayaan terbaik\n- Beli lumpia basah khas Semarang di dekat lokasi",
      source: "TikTok",
      author: "Alippp | Hotel & Wisata",
      collectionId: "col_liburan",
      isPinned: false,
      isReviewed: false,
      tags: ["liburan", "wisata", "semarang"],
      notes: "Rencana trip akhir tahun bareng teman.",
      createdAt: now - 3600000 * 4,
      updatedAt: now,
      deletedAt: null,
      image:
        "https://images.unsplash.com/photo-1596422846543-75c6fc197f07?w=800",
    },
    {
      id: "item_demo_3",
      url: "https://id.pinterest.com/pin/japandi-living-room-inspo/",
      title: "Inspirasi Dekorasi Ruang Tamu Minimalis Gaya Japandi",
      description:
        "Konsep perpaduan minimalis Jepang dan Skandinavia dengan kayu natural, pencahayaan alami, dan furnitur fungsional.",
      source: "Pinterest",
      author: "Studio Desain",
      collectionId: "col_rumah",
      isPinned: true,
      isReviewed: true,
      tags: ["interior", "japandi", "dekorasi", "minimalis"],
      notes: "Warna dinding rekomendasi: Warm White atau Cream.",
      createdAt: now - 3600000 * 24,
      updatedAt: now,
      deletedAt: null,
      image:
        "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=800",
    },
    {
      id: "item_demo_4",
      url: "https://www.instagram.com/reel/kyoto_travel_guide/",
      title: "Itinerary 5 Hari Keliling Kyoto & Hidden Gems Murah",
      description:
        "Panduan lengkap keliling Arashiyama, kuil tersembunyi, dan kuliner matcha authentic.",
      source: "Instagram",
      author: "Traveler ID",
      collectionId: "col_liburan",
      isPinned: false,
      isReviewed: true,
      tags: ["jepang", "kyoto", "travel", "itinerary"],
      notes: "Gunakan Kansai Thru Pass untuk transportasi hemat.",
      createdAt: now - 3600000 * 48,
      updatedAt: now,
      deletedAt: null,
      image:
        "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800",
    },
    {
      id: "item_demo_5",
      url: "https://reactnative.dev/docs/intro-to-react-native",
      title: "Arsitektur Expo Router & TypeScript Terbaik untuk Aplikasi Mobile",
      description:
        "Panduan best practice struktur folder, local-first state, dan Neobrutalist design.",
      source: "Web",
      collectionId: systemCollection.id,
      isPinned: true,
      isReviewed: true,
      tags: ["coding", "reactnative", "typescript", "pbp"],
      notes: "Referensi untuk presentasi Final Project PBP.",
      createdAt: now - 3600000 * 72,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: "item_demo_lomba",
      url: "https://instagram.com/p/lomba-desain-nasional-2026",
      title: "Lomba Desain UI/UX & Web Nasional 2026",
      description:
        "Pendaftaran Kompetisi UI/UX Nasional tingkat mahasiswa. Tema: Inovasi Digital untuk Masa Depan.\n\nBatas Pengumpulan: 25 November 2026\nHadiah total: Rp 25.000.000",
      source: "Instagram",
      author: "BEM Fasilkom",
      collectionId: systemCollection.id,
      isPinned: true,
      isReviewed: false,
      tags: ["lomba", "uiux", "kompetisi", "desain"],
      notes: "Tim terdiri dari 3 orang. Proposal wajib dikirim sebelum deadline.",
      createdAt: now - 3600000 * 5,
      updatedAt: now,
      deletedAt: null,
      deadline: now + 3600000 * 24 * 3,
      reminderTiming: "h3",
    },
    {
      id: "item_demo_6",
      url: "https://twitter.com/design_gems/status/189283749281",
      title: "Prinsip Neobrutalisme dalam Desain Antarmuka Modern 2026",
      description:
        "Kombinasi border 2px, shadow offset tajam, dan kontras warna pastel cerah.",
      source: "X",
      collectionId: systemCollection.id,
      isPinned: false,
      isReviewed: false,
      tags: ["ui", "design", "neobrutalism"],
      notes: "Palet warna cocok untuk maskot SimpanIn.",
      createdAt: now - 3600000 * 96,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  return { collections, items };
}
