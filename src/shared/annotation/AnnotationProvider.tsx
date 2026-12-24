import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { CURRENT_SCHEMA_VERSION } from '../../core/schema';
import type { MemoryEvent } from '../../core/schema';
import type { IStorageAdapter } from '../../core/storage/adapter';
import type { AnnotationColor, AnnotationStyle } from './range-merge';

export type AnnotationTool = 'off' | AnnotationStyle;
export type AnnotationEvent = Extract<MemoryEvent, { type: 'ANNOTATION' }>;

export interface AddAnnotationInput {
  blockId: string;
  paragraphId: string;
  startOffset: number;
  endOffset: number;
  note?: string;
}

export interface AnnotationContextValue {
  tool: AnnotationTool;
  color: AnnotationColor;
  /** Current class + material ANNOTATION events, in creation order. */
  annotations: AnnotationEvent[];
  setTool: (tool: AnnotationTool) => void;
  setColor: (color: AnnotationColor) => void;
  addAnnotation: (input: AddAnnotationInput) => Promise<AnnotationEvent | null>;
  removeAnnotation: (id: string) => Promise<void>;
}

export interface AnnotationProviderProps {
  storage: IStorageAdapter;
  classId: string | null;
  materialId: string;
  /**
   * Changing this value reloads the persisted annotations (e.g. the material's
   * `updatedAt`, because saving an edit may move or remove annotations).
   */
  reloadKey?: string | number;
  children: ReactNode;
}

const AnnotationContext = createContext<AnnotationContextValue | null>(null);

let annotationCounter = 0;

function createAnnotationId(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto !== undefined && typeof webCrypto.randomUUID === 'function') {
    return `ann-${webCrypto.randomUUID()}`;
  }
  annotationCounter += 1;
  return `ann-${Date.now().toString(36)}-${annotationCounter}`;
}

/**
 * Classroom-wide annotation engine provider.
 *
 * Annotations are persisted as `ANNOTATION` MemoryEvents through the storage
 * adapter and naturally isolated by `classId`. The provider only holds the
 * current class + material list and the active annotation tool state.
 */
export function AnnotationProvider({
  storage,
  classId,
  materialId,
  reloadKey,
  children,
}: AnnotationProviderProps): ReactNode {
  const [tool, setTool] = useState<AnnotationTool>('off');
  const [color, setColor] = useState<AnnotationColor>('yellow');
  const [annotations, setAnnotations] = useState<AnnotationEvent[]>([]);

  useEffect(() => {
    setAnnotations([]);
    if (classId === null || classId === '') return;
    let cancelled = false;
    storage
      .queryMemoryEvents({ classId, materialId, type: 'ANNOTATION' })
      .then((events) => {
        if (cancelled) return;
        const list = events.filter((event): event is AnnotationEvent => event.type === 'ANNOTATION');
        list.sort((a, b) => a.createdAt - b.createdAt);
        setAnnotations(list);
      })
      .catch(() => {
        if (!cancelled) setAnnotations([]);
      });
    return () => {
      cancelled = true;
    };
  }, [storage, classId, materialId, reloadKey]);

  const addAnnotation = useCallback(
    async (input: AddAnnotationInput): Promise<AnnotationEvent | null> => {
      if (classId === null || classId === '') return null;
      if (input.endOffset <= input.startOffset) return null;
      const note = input.note?.trim();
      const event: AnnotationEvent = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: createAnnotationId(),
        type: 'ANNOTATION',
        classId,
        materialId,
        blockId: input.blockId,
        paragraphId: input.paragraphId,
        startOffset: input.startOffset,
        endOffset: input.endOffset,
        style: tool === 'off' ? 'highlight' : tool,
        color,
        ...(note !== undefined && note !== '' ? { note } : {}),
        createdAt: Date.now(),
      };
      await storage.appendMemoryEvent(event);
      setAnnotations((previous) => [...previous, event]);
      return event;
    },
    [storage, classId, materialId, tool, color],
  );

  const removeAnnotation = useCallback(
    async (id: string): Promise<void> => {
      await storage.deleteMemoryEvent(id);
      setAnnotations((previous) => previous.filter((event) => event.id !== id));
    },
    [storage],
  );

  const value = useMemo<AnnotationContextValue>(
    () => ({ tool, color, annotations, setTool, setColor, addAnnotation, removeAnnotation }),
    [tool, color, annotations, addAnnotation, removeAnnotation],
  );

  return <AnnotationContext.Provider value={value}>{children}</AnnotationContext.Provider>;
}

/** Returns null outside an AnnotationProvider so consumers can degrade gracefully. */
export function useAnnotations(): AnnotationContextValue | null {
  return useContext(AnnotationContext);
}

export default AnnotationProvider;
