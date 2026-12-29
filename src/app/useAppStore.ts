import { create } from 'zustand';
import type { ClassProfile, Material } from '../core/schema';
import {
  clampPassageFontSize,
  clampQuestionFontSize,
  DEFAULT_PASSAGE_FONT_SIZE,
  DEFAULT_QUESTION_FONT_SIZE,
} from './font-settings';
import { currentHash, formatHash, parseHash, writeHash } from './route';
import type { AppRoute } from './route';

export type StageMode = 'teach' | 'prep';
export type IngestTab = 'ai' | 'quick' | 'api';
export type TeachDockSide = 'right' | 'left';

export interface AppState {
  route: AppRoute;
  classes: ClassProfile[];
  currentClassId: string | null;
  materials: Material[];
  activeMaterialId: string | null;
  activeBlockId: string | null;
  stageMode: StageMode;
  passageFontSize: number;
  questionFontSize: number;
  showContextVocabMarks: boolean;
  showTranslation: boolean;
  onlyDifficult: boolean;
  teachDockSide: TeachDockSide;
  ingestTab: IngestTab;
  hydrated: boolean;

  hydrate: (classes: ClassProfile[], materials: Material[]) => void;
  setCurrentClassId: (classId: string) => void;
  addClass: (profile: ClassProfile) => void;
  openLibrary: () => void;
  openIngest: (tab?: IngestTab) => void;
  openAnalytics: () => void;
  openMaterial: (materialId: string) => void;
  setActiveBlockId: (blockId: string | null) => void;
  setStageMode: (mode: StageMode) => void;
  toggleStageMode: () => void;
  setPassageFontSize: (size: number) => void;
  adjustPassageFontSize: (delta: number) => void;
  setQuestionFontSize: (size: number) => void;
  adjustQuestionFontSize: (delta: number) => void;
  setShowContextVocabMarks: (value: boolean) => void;
  toggleContextVocabMarks: () => void;
  setShowTranslation: (value: boolean) => void;
  toggleTranslation: () => void;
  setOnlyDifficult: (value: boolean) => void;
  toggleOnlyDifficult: () => void;
  setTeachDockSide: (side: TeachDockSide) => void;
  toggleTeachDockSide: () => void;
  setIngestTab: (tab: IngestTab) => void;
  upsertMaterial: (material: Material) => void;
  removeMaterial: (materialId: string) => void;
  syncFromHash: () => void;
}

function sortMaterials(materials: Material[]): Material[] {
  return [...materials].sort((a, b) => b.updatedAt - a.updatedAt);
}

function firstBlockId(material: Material | undefined): string | null {
  return material?.blocks[0]?.id ?? null;
}

function pickBlockId(material: Material, preferred: string | null): string | null {
  if (preferred !== null && material.blocks.some((block) => block.id === preferred)) {
    return preferred;
  }
  return firstBlockId(material);
}

function isTeachRoute(route: AppRoute): boolean {
  return route === 'teach';
}

export const useAppStore = create<AppState>((set, get) => ({
  route: 'library',
  classes: [],
  currentClassId: null,
  materials: [],
  activeMaterialId: null,
  activeBlockId: null,
  stageMode: 'teach',
  passageFontSize: DEFAULT_PASSAGE_FONT_SIZE,
  questionFontSize: DEFAULT_QUESTION_FONT_SIZE,
  showContextVocabMarks: true,
  showTranslation: false,
  onlyDifficult: false,
  teachDockSide: 'right',
  ingestTab: 'ai',
  hydrated: false,

  hydrate: (classes, materials) => {
    set((state) => {
      const nextMaterials = sortMaterials(materials);
      const currentClassId = classes.some((item) => item.id === state.currentClassId)
        ? state.currentClassId
        : (classes[0]?.id ?? null);
      const requested = state.activeMaterialId;
      const requestedMaterial = nextMaterials.find((item) => item.id === requested);
      const route: AppRoute =
        state.route === 'teach' && requestedMaterial === undefined ? 'library' : state.route;
      const activeMaterialId =
        route === 'teach'
          ? (requestedMaterial?.id ?? null)
          : requested !== null && nextMaterials.some((item) => item.id === requested)
            ? requested
            : null;
      const activeMaterial = nextMaterials.find((item) => item.id === activeMaterialId);
      return {
        classes,
        materials: nextMaterials,
        currentClassId,
        route,
        activeMaterialId,
        activeBlockId:
          activeMaterial === undefined ? null : pickBlockId(activeMaterial, state.activeBlockId),
        hydrated: true,
      };
    });
  },

  setCurrentClassId: (classId) => {
    if (!get().classes.some((item) => item.id === classId)) {
      return;
    }
    set({ currentClassId: classId });
  },

  addClass: (profile) => {
    set((state) => {
      const classes = [
        ...state.classes.filter((item) => item.id !== profile.id),
        profile,
      ].sort((a, b) => a.createdAt - b.createdAt);
      return { classes, currentClassId: profile.id };
    });
  },

  openLibrary: () => {
    set({ route: 'library' });
    writeHash(formatHash({ route: 'library', materialId: null }));
  },

  openIngest: (tab = 'ai') => {
    set({ route: 'ingest', ingestTab: tab });
    writeHash(formatHash({ route: 'ingest', materialId: null }));
  },

  openAnalytics: () => {
    set({ route: 'analytics' });
    writeHash(formatHash({ route: 'analytics', materialId: null }));
  },

  openMaterial: (materialId) => {
    const material = get().materials.find((item) => item.id === materialId);
    if (material === undefined) {
      return;
    }
    const changed = get().activeMaterialId !== material.id;
    set((state) => ({
      route: 'teach',
      activeMaterialId: material.id,
      activeBlockId: pickBlockId(material, changed ? null : state.activeBlockId),
      stageMode: 'teach',
      ...(changed ? { onlyDifficult: false, showTranslation: false } : {}),
    }));
    writeHash(formatHash({ route: 'teach', materialId: material.id }));
  },

  setActiveBlockId: (blockId) => {
    set({ activeBlockId: blockId });
  },

  setStageMode: (mode) => {
    set({ stageMode: mode });
  },

  toggleStageMode: () => {
    set((state) => ({ stageMode: state.stageMode === 'teach' ? 'prep' : 'teach' }));
  },

  setPassageFontSize: (size) => {
    set({ passageFontSize: clampPassageFontSize(size) });
  },

  adjustPassageFontSize: (delta) => {
    set((state) => ({ passageFontSize: clampPassageFontSize(state.passageFontSize + delta) }));
  },

  setQuestionFontSize: (size) => {
    set({ questionFontSize: clampQuestionFontSize(size) });
  },

  adjustQuestionFontSize: (delta) => {
    set((state) => ({ questionFontSize: clampQuestionFontSize(state.questionFontSize + delta) }));
  },

  setShowContextVocabMarks: (value) => {
    set({ showContextVocabMarks: value });
  },

  toggleContextVocabMarks: () => {
    set((state) => ({ showContextVocabMarks: !state.showContextVocabMarks }));
  },

  setShowTranslation: (value) => {
    set({ showTranslation: value });
  },

  toggleTranslation: () => {
    set((state) => ({ showTranslation: !state.showTranslation }));
  },

  setOnlyDifficult: (value) => {
    set({ onlyDifficult: value });
  },

  toggleOnlyDifficult: () => {
    set((state) => ({ onlyDifficult: !state.onlyDifficult }));
  },

  setTeachDockSide: (side) => {
    set({ teachDockSide: side });
  },

  toggleTeachDockSide: () => {
    set((state) => ({ teachDockSide: state.teachDockSide === 'right' ? 'left' : 'right' }));
  },

  setIngestTab: (tab) => {
    set({ ingestTab: tab });
  },

  upsertMaterial: (material) => {
    set((state) => {
      const materials = sortMaterials([
        material,
        ...state.materials.filter((item) => item.id !== material.id),
      ]);
      const active = state.activeMaterialId === material.id ? material : undefined;
      return {
        materials,
        activeBlockId:
          active === undefined ? state.activeBlockId : pickBlockId(active, state.activeBlockId),
      };
    });
  },

  removeMaterial: (materialId) => {
    const state = get();
    const wasActive = state.activeMaterialId === materialId;
    set({
      materials: state.materials.filter((item) => item.id !== materialId),
      activeMaterialId: wasActive ? null : state.activeMaterialId,
      activeBlockId: wasActive ? null : state.activeBlockId,
      route: wasActive && state.route === 'teach' ? 'library' : state.route,
      stageMode: wasActive && state.route === 'teach' ? 'teach' : state.stageMode,
    });
    if (wasActive && state.route === 'teach') {
      writeHash(formatHash({ route: 'library', materialId: null }));
    }
  },

  syncFromHash: () => {
    set((state) => {
      const parsed = parseHash(currentHash());
      if (parsed.route === 'ingest') {
        return { route: 'ingest' };
      }
      if (parsed.route === 'analytics') {
        return { route: 'analytics' };
      }
      if (parsed.route !== 'teach') {
        return { route: 'library' };
      }
      const target =
        parsed.materialId !== null
          ? state.materials.find((item) => item.id === parsed.materialId)
          : (state.materials.find((item) => item.id === state.activeMaterialId) ??
            state.materials[0]);
      if (target === undefined) {
        return { route: 'library', activeMaterialId: null, activeBlockId: null };
      }
      const changed = state.activeMaterialId !== target.id;
      return {
        route: 'teach',
        activeMaterialId: target.id,
        activeBlockId: pickBlockId(target, changed ? null : state.activeBlockId),
        stageMode: 'teach',
        ...(changed ? { onlyDifficult: false, showTranslation: false } : {}),
      };
    });
    if (isTeachRoute(get().route) && get().activeMaterialId === null) {
      writeHash(formatHash({ route: 'library', materialId: null }));
    }
  },
}));
