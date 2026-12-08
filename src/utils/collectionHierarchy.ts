import { Collection } from "../types/models";

/**
 * Mengambil semua ID subkoleksi (anak, cucu, cicit, dst.) dari suatu koleksi.
 * Digunakan untuk mencegah pemindahan koleksi ke dalam subkoleksinya sendiri (circular dependency).
 */
export function getDescendantCollectionIds(
  collectionId: string,
  allCollections: Collection[]
): Set<string> {
  const descendants = new Set<string>();
  const queue: string[] = [collectionId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const c of allCollections) {
      if (c.parentId === currentId && !descendants.has(c.id)) {
        descendants.add(c.id);
        queue.push(c.id);
      }
    }
  }

  return descendants;
}

/**
 * Menghasilkan daftar koleksi induk yang valid untuk dipilih.
 * Subkoleksi dibatasi maksimal 1 tingkat (Koleksi Utama -> Subkoleksi):
 * 1. Hanya koleksi utama (!c.parentId) yang boleh menjadi induk.
 * 2. Jika koleksi yang diedit sudah memiliki subkoleksi, ia harus tetap menjadi koleksi utama (return []).
 */
export function getValidParentCollections(
  editingCollection: Collection | null | undefined,
  allCollections: Collection[]
): Collection[] {
  if (!editingCollection) {
    return allCollections.filter((c) => !c.parentId);
  }

  const hasChildren = allCollections.some((c) => c.parentId === editingCollection.id);
  if (hasChildren) {
    return [];
  }

  return allCollections.filter(
    (c) => !c.parentId && c.id !== editingCollection.id
  );
}

/**
 * Memvalidasi apakah target parentId aman untuk dijadikan induk bagi collectionId (maksimal 1 tingkat subkoleksi).
 */
export function isValidParentChoice(
  collectionId: string,
  targetParentId: string | null | undefined,
  allCollections: Collection[]
): boolean {
  if (!targetParentId) return true; // null/undefined selalu aman (menjadi koleksi utama)
  if (targetParentId === collectionId) return false; // tidak boleh menjadi induk dirinya sendiri

  const hasChildren = allCollections.some((c) => c.parentId === collectionId);
  if (hasChildren) return false;

  const targetParent = allCollections.find((c) => c.id === targetParentId);
  return Boolean(targetParent && !targetParent.parentId);
}

/**
 * Memulihkan dan membersihkan hierarki koleksi dari circular dependency (loop perulangan)
 * atau parentId yang tidak valid / merujuk ke koleksi yang sudah tidak ada.
 * Menjamin semua koleksi tetap dapat diakses di antarmuka pengguna tanpa hilang atau rusak.
 */
export function sanitizeCollectionHierarchy(collections: Collection[]): Collection[] {
  if (!Array.isArray(collections)) return [];

  const colMap = new Map<string, Collection>();
  collections.forEach((c) => {
    if (c && c.id) {
      colMap.set(c.id, c);
    }
  });

  return collections.map((col) => {
    if (!col || !col.parentId) return col;

    // Lacak rantai induk ke atas untuk memastikan tidak ada loop dan induknya eksis
    const visited = new Set<string>([col.id]);
    let currParentId: string | null = col.parentId;

    while (currParentId) {
      if (visited.has(currParentId)) {
        // Terdeteksi perulangan siklus! Putuskan siklus dengan menjadikannya root
        return { ...col, parentId: null };
      }
      visited.add(currParentId);
      const parentCol = colMap.get(currParentId);
      if (!parentCol) {
        // Induk tidak ditemukan di database! Putuskan referensi ke root
        return { ...col, parentId: null };
      }
      if (parentCol.parentId) {
        // Batasi maksimal 1 tingkat subkoleksi: jika induknya juga punya induk, tarik ke induk teratas
        currParentId = parentCol.parentId;
        continue;
      }
      if (currParentId !== col.parentId) {
        return { ...col, parentId: currParentId };
      }
      break;
    }

    return col;
  });
}

export interface CollectionDirectoryEntry {
  collection: Collection;
  depth: 0 | 1;
  parentName: string | null;
  childCount: number;
  isLastChild: boolean;
}

function compareCollectionNames(a: Collection, b: Collection): number {
  const aSys = Boolean(a.isSystem || a.id === "inbox");
  const bSys = Boolean(b.isSystem || b.id === "inbox");
  if (aSys !== bSys) return aSys ? -1 : 1;
  return a.name
    .trim()
    .localeCompare(b.name.trim(), "id", { sensitivity: "base", numeric: true });
}

/**
 * Flattens collections into a deterministic directory-tree order:
 * each root folder is immediately followed by its direct subcollections.
 */
export function buildCollectionDirectoryEntries(
  collections: Collection[]
): CollectionDirectoryEntry[] {
  const clean = sanitizeCollectionHierarchy(collections);
  const childrenByParent = new Map<string, Collection[]>();
  const roots: Collection[] = [];

  for (const col of clean) {
    if (!col || !col.id) continue;
    if (!col.parentId) {
      roots.push(col);
    } else {
      const list = childrenByParent.get(col.parentId) || [];
      list.push(col);
      childrenByParent.set(col.parentId, list);
    }
  }

  roots.sort(compareCollectionNames);

  const entries: CollectionDirectoryEntry[] = [];
  for (const root of roots) {
    const children = (childrenByParent.get(root.id) || []).sort(
      compareCollectionNames
    );
    entries.push({
      collection: root,
      depth: 0,
      parentName: null,
      childCount: children.length,
      isLastChild: false,
    });
    children.forEach((child, idx) => {
      entries.push({
        collection: child,
        depth: 1,
        parentName: root.name,
        childCount: 0,
        isLastChild: idx === children.length - 1,
      });
    });
  }

  return entries;
}

/**
 * Returns the target collection, optional parent, and compact breadcrumb label.
 */
export function getCollectionBreadcrumb(
  collectionId: string,
  collections: Collection[]
): {
  collection: Collection | null;
  parent: Collection | null;
  pathLabel: string;
} {
  const clean = sanitizeCollectionHierarchy(collections);
  const col = clean.find((c) => c.id === collectionId) || clean[0] || null;
  if (!col) {
    return { collection: null, parent: null, pathLabel: "Utama" };
  }
  const parent = col.parentId
    ? clean.find((c) => c.id === col.parentId) || null
    : null;
  return {
    collection: col,
    parent,
    pathLabel: parent ? `${parent.name} / ${col.name}` : col.name,
  };
}
