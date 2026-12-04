import { create } from "zustand";

export type NeoToastTone = "success" | "info" | "warning" | "danger";

export interface NeoToastPayload {
  id: number;
  message: string;
  tone?: NeoToastTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastStoreState {
  toast: NeoToastPayload | null;
  showToast: (payload: Omit<NeoToastPayload, "id">) => number;
  hideToast: (id?: number) => void;
}

let nextToastId = 1;

export const useToastStore = create<ToastStoreState>((set) => ({
  toast: null,
  showToast: (payload) => {
    const id = nextToastId++;
    set({
      toast: {
        id,
        tone: "success",
        durationMs: 3600,
        ...payload,
      },
    });
    return id;
  },
  hideToast: (id) =>
    set((state) => {
      if (id !== undefined && state.toast?.id !== id) {
        return state;
      }
      return { toast: null };
    }),
}));

export function showNeoToast(payload: Omit<NeoToastPayload, "id">): number {
  return useToastStore.getState().showToast(payload);
}

export function hideNeoToast(id?: number): void {
  useToastStore.getState().hideToast(id);
}
