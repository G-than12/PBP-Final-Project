export interface Collection {
  id: string;
  name: string;
  color: string;
  icon: string;
  isSystem?: boolean;
  parentId?: string | null; // Unlimited nested subcollections
  createdAt: number;
  updatedAt?: number;
  deletedAt?: number | null;
}

export interface SavedItem {
  id: string;
  url: string;
  title: string;
  description: string;
  source: string; // "TikTok", "Instagram", "Pinterest", "X", "YouTube", "Web"
  collectionId: string;
  isPinned: boolean;
  isReviewed: boolean;
  tags: string[];
  notes: string;
  createdAt: number;
  updatedAt?: number;
  deletedAt?: number | null;
  image?: string;
  author?: string;
  deadline?: number | null; // Unix timestamp in ms
  reminderTiming?: "h3" | "h1" | "h0" | "custom" | null;
  reminderNotificationId?: string | null;
  customReminderTime?: number | null;
}

export type SortOption = "newest" | "oldest" | "title" | "unreviewed";

export interface AppSettings {
  darkMode: boolean;
  homeTitle: [string, string];
  cloudSyncEnabled: boolean;
  autoExtractMetadata: boolean;
  notificationsEnabled: boolean;
  lastBackupDate?: string;
  lastCloudSyncAt?: number | null;
  settingsUpdatedAt?: number | null;
}

export interface SyncTombstone {
  id: string;
  deletedAt: number;
  updatedAt: number;
}

export type SyncEntityType = "collection" | "item";
export type SyncMutationOperation = "upsert" | "delete";

export interface PendingSyncMutation {
  key: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncMutationOperation;
  timestamp: number;
  retryCount: number;
  lastAttemptAt?: number;
  lastError?: string;
}

