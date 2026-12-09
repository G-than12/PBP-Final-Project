import { useCallback, useEffect, useRef, useState } from "react";

export interface DebouncedNoteControllerOptions {
  delayMs?: number;
  onCommit: (itemId: string, notes: string) => void;
}

/**
 * Framework-agnostic controller that coalesces rapid note edits into a single
 * store write after `delayMs` of inactivity, while supporting immediate flush/cancel.
 */
export function createDebouncedNoteController(
  options: DebouncedNoteControllerOptions
) {
  const delayMs = options.delayMs ?? 450;
  let activeItemId: string | undefined;
  let storedNotes = "";
  let draft = "";
  let dirty = false;
  let suppressedDeleteId: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flush = (): boolean => {
    clearTimer();
    if (!dirty || !activeItemId || suppressedDeleteId === activeItemId) {
      dirty = false;
      return false;
    }
    dirty = false;
    if (draft !== storedNotes) {
      storedNotes = draft;
      options.onCommit(activeItemId, draft);
      return true;
    }
    return false;
  };

  const cancel = () => {
    clearTimer();
    dirty = false;
    suppressedDeleteId = activeItemId ?? null;
  };

  const syncFromSource = (
    nextItemId: string | undefined,
    nextStoredNotes: string
  ): { changed: boolean; draft: string } => {
    if (nextItemId !== activeItemId) {
      flush();
      activeItemId = nextItemId;
      storedNotes = nextStoredNotes;
      draft = nextStoredNotes;
      dirty = false;
      suppressedDeleteId = null;
      return { changed: true, draft };
    }

    storedNotes = nextStoredNotes;
    if (!dirty && draft !== nextStoredNotes) {
      draft = nextStoredNotes;
      return { changed: true, draft };
    }
    return { changed: false, draft };
  };

  const changeDraft = (nextText: string): string => {
    draft = nextText;
    dirty = true;
    suppressedDeleteId = null;
    clearTimer();
    if (activeItemId) {
      timer = setTimeout(() => {
        timer = null;
        flush();
      }, delayMs);
    }
    return draft;
  };

  return {
    getDraft: () => draft,
    isDirty: () => dirty,
    syncFromSource,
    changeDraft,
    flush,
    cancel,
  };
}

export interface UseDebouncedNoteEditorParams {
  itemId: string | undefined;
  storedNotes: string;
  onCommit: (itemId: string, notes: string) => void;
  delayMs?: number;
}

export function useDebouncedNoteEditor({
  itemId,
  storedNotes,
  onCommit,
  delayMs = 450,
}: UseDebouncedNoteEditorParams) {
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  const controllerRef = useRef<ReturnType<
    typeof createDebouncedNoteController
  > | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createDebouncedNoteController({
      delayMs,
      onCommit: (id, notes) => onCommitRef.current(id, notes),
    });
    controllerRef.current.syncFromSource(itemId, storedNotes);
  }

  const [noteText, setNoteText] = useState<string>(() => storedNotes);

  useEffect(() => {
    const sync = controllerRef.current!.syncFromSource(itemId, storedNotes);
    if (sync.changed) {
      setNoteText(sync.draft);
    }
  }, [itemId, storedNotes]);

  useEffect(() => {
    const controller = controllerRef.current!;
    return () => {
      controller.flush();
    };
  }, []);

  const handleChangeNote = useCallback((nextText: string) => {
    const updated = controllerRef.current!.changeDraft(nextText);
    setNoteText(updated);
  }, []);

  const flushPendingNote = useCallback(() => {
    controllerRef.current!.flush();
  }, []);

  const cancelPendingNote = useCallback(() => {
    controllerRef.current!.cancel();
  }, []);

  return {
    noteText,
    handleChangeNote,
    flushPendingNote,
    cancelPendingNote,
  };
}
