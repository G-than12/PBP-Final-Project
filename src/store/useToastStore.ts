import { create } from "zustand";

export type NeoToastTone = "success" | "info" | "warning" | "danger";
export type BottomDockKind = "fab" | "batchBar";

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
  activeFabCount: number;
  activeBatchBarCount: number;
  showToast: (payload: Omit<NeoToastPayload, "id">) => number;
  hideToast: (id?: number) => void;
  registerBottomDock: (kind: BottomDockKind) => () => void;
}

let nextToastId = 1;

export const useToastStore = create<ToastStoreState>((set) => ({
  toast: null,
  activeFabCount: 0,
  activeBatchBarCount: 0,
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
  registerBottomDock: (kind) => {
    let cleaned = false;
    set((state) =>
      kind === "fab"
        ? { activeFabCount: state.activeFabCount + 1 }
        : { activeBatchBarCount: state.activeBatchBarCount + 1 }
    );
    return () => {
      if (cleaned) return;
      cleaned = true;
      set((state) =>
        kind === "fab"
          ? { activeFabCount: Math.max(0, state.activeFabCount - 1) }
          : { activeBatchBarCount: Math.max(0, state.activeBatchBarCount - 1) }
      );
    };
  },
}));

export function showNeoToast(payload: Omit<NeoToastPayload, "id">): number {
  return useToastStore.getState().showToast(payload);
}

export function hideNeoToast(id?: number): void {
  useToastStore.getState().hideToast(id);
}
