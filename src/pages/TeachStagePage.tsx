/**
 * Teaching stage (`/teach`): the classroom surface for one material.
 *
 * Page shell only — block rendering is resolved through the registry and the
 * plugin's own `TeachView`, never through a switch on `block.type`. The shared
 * word engine provider lives here (exactly one instance, remounted per
 * class+material) and the shared presenter stepper is scoped to the active
 * block and to teaching mode.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAppStore } from '../app/useAppStore';
import { readerScale } from '../app/font-settings';
import type { Block, ContextVocabItem } from '../core/schema';
import { useStorage } from '../app/storage-context';
import { blockRegistry } from '../core/registry';
import type { StageColumnView } from '../core/registry';
import { MediaAssetProvider } from '../shared/audio-player';
import { WordEngineProvider } from '../shared/word-engine';
import { AnnotationProvider } from '../shared/annotation';
import { ClassCorpusProvider } from '../shared/class-corpus';
import { PhraseCollector } from './teach/PhraseCollector';
import { PrepPanel } from './teach/PrepPanel';
import { TeachBottomDock } from './teach/TeachBottomDock';
import type { BottomDockDrawer } from './teach/TeachBottomDock';
import { TeachReader } from './teach/TeachReader';
import { TeachTopbar } from './teach/TeachTopbar';
import { WhiteboardOverlay } from './teach/WhiteboardOverlay';
import { appendPhraseToBlock, upsertContextVocab } from './teach/stage-save-helpers';
import type { PhraseInput, SaveOutcome } from './teach/stage-save-helpers';
import { useFullscreen } from './teach/useFullscreen';
import { useQuestionResults } from './teach/useQuestionResults';
import { useStageHandlers } from './teach/useStageHandlers';
import { useTeachActions } from './teach/useTeachActions';
import { useTeachStepper } from './teach/useTeachStepper';
import { findMemoryCallbacks } from '../core/services/analytics/callback';
import type { MemoryCallbackResult } from '../core/services/analytics/callback';
import { MemoryCallbackPanel } from './teach/MemoryCallbackPanel';
import { ReviewHandoutModal } from './print/ReviewHandoutModal';

export function TeachStagePage(): ReactNode {
  const storage = useStorage();
  const currentClassId = useAppStore((state) => state.currentClassId);
  const materials = useAppStore((state) => state.materials);
  const activeMaterialId = useAppStore((state) => state.activeMaterialId);
  const activeBlockId = useAppStore((state) => state.activeBlockId);
  const stageMode = useAppStore((state) => state.stageMode);
  const passageFontSize = useAppStore((state) => state.passageFontSize);
  const questionFontSize = useAppStore((state) => state.questionFontSize);
  const showContextVocabMarks = useAppStore((state) => state.showContextVocabMarks);
  const showTranslation = useAppStore((state) => state.showTranslation);
  const onlyDifficult = useAppStore((state) => state.onlyDifficult);
  const toggleContextVocabMarks = useAppStore((state) => state.toggleContextVocabMarks);
  const toggleOnlyDifficult = useAppStore((state) => state.toggleOnlyDifficult);
  const toggleTranslation = useAppStore((state) => state.toggleTranslation);

  const material = useMemo(
    () => materials.find((item) => item.id === activeMaterialId),
    [materials, activeMaterialId],
  );
  const activeBlock = useMemo(
    () =>
      material === undefined
        ? undefined
        : (material.blocks.find((block) => block.id === activeBlockId) ??
          material.blocks[0]),
    [material, activeBlockId],
  );
  const plugin =
    activeBlock === undefined ? undefined : blockRegistry.get(activeBlock.type);

  const { results: questionResults, refresh: refreshQuestionResults } =
    useQuestionResults(storage, currentClassId, material?.id ?? null);
  const {
    snapshot,
    next,
    prev,
    toggleEvidence,
    toggleAnswer,
    activeHasEvidence,
    clear: clearFocus,
    jumpTo,
  } = useTeachStepper({
    plugin,
    block: activeBlock,
    onlyDifficult,
    questionResults,
    enabled: stageMode === 'teach',
  });
  const {
    handleSelectBlock,
    handleSpotlightJump,
    handleBack,
    handleToggleStageMode,
    handlePassageFontDecrease,
    handlePassageFontIncrease,
    handleQuestionFontDecrease,
    handleQuestionFontIncrease,
    handleToggleBigScreenFont,
  } = useStageHandlers({ clearFocus, jumpTo });
  const actions = useTeachActions({
    storage,
    material,
    classId: currentClassId,
    block: activeBlock,
    refreshQuestionResults,
  });
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen();
  const [memoryCallback, setMemoryCallback] = useState<MemoryCallbackResult | null>(null);
  const [memoryCallbackOpen, setMemoryCallbackOpen] = useState(false);
  const [handoutOpen, setHandoutOpen] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [columnView, setColumnView] = useState<StageColumnView>('both');
  const [openDrawer, setOpenDrawer] = useState<BottomDockDrawer>(null);

  const supportsColumnView = useMemo(() => {
    if (plugin === undefined || activeBlock === undefined) return false;
    const checker = plugin.supportsColumnView as ((block: Block) => boolean) | undefined;
    return checker !== undefined ? checker(activeBlock) : false;
  }, [plugin, activeBlock]);

  useEffect(() => {
    setHandoutOpen(false);
  }, [material?.id, currentClassId]);

  useEffect(() => {
    setMemoryCallbackOpen(false);
    if (material === undefined || currentClassId === null) {
      setMemoryCallback(null);
      return;
    }
    let cancelled = false;
    storage
      .queryMemoryEvents({ classId: currentClassId })
      .then((events) => {
        if (!cancelled) {
          setMemoryCallback(findMemoryCallbacks({ material, materials, events }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMemoryCallback(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [storage, currentClassId, material, materials]);

  const memoryCallbackCount =
    memoryCallback === null
      ? 0
      : memoryCallback.items.length + memoryCallback.weakKnowledge.length;

  // Switching block (or material) clears the current spotlight focus. The
  // handler below clears eagerly; this effect also covers external store
  // changes such as `openMaterial` / `hydrate`.
  const focusScopeKey = `${material?.id ?? ''}:${activeBlock?.id ?? ''}`;
  useEffect(() => {
    clearFocus();
    setColumnView('both');
    setOpenDrawer(null);
  }, [focusScopeKey, clearFocus]);

  // Locating evidence requires the passage column to be visible, but only when
  // entering evidence or jumping to another question's evidence (never fighting
  // an explicit manual switch to questions).
  const evidenceKey =
    snapshot.phase === 'evidence' ? `${snapshot.phase}:${snapshot.activeQuestionId ?? ''}` : '';
  const prevEvidenceKeyRef = useRef(evidenceKey);
  useEffect(() => {
    const prevKey = prevEvidenceKeyRef.current;
    prevEvidenceKeyRef.current = evidenceKey;
    if (evidenceKey !== '' && evidenceKey !== prevKey && columnView === 'questions') {
      setColumnView('both');
    }
  }, [evidenceKey, columnView]);

  // Temporary whiteboard never survives a block / material / class switch or
  // leaving the teaching stage (the overlay unmounts, dropping its strokes).
  useEffect(() => {
    setWhiteboardOpen(false);
  }, [currentClassId, material?.id, activeBlock?.id]);

  const saveBlock = actions.saveBlockEdit;
  const handleSavePhrase = useCallback(
    async (input: PhraseInput): Promise<SaveOutcome> => {
      if (activeBlock === undefined) {
        return { ok: false, message: '当前没有可保存的题块' };
      }
      const outcome = await saveBlock(appendPhraseToBlock(activeBlock, input));
      return { ok: outcome.ok, message: outcome.message };
    },
    [activeBlock, saveBlock],
  );
  const saveMaterial = actions.saveMaterialEdit;
  const handleSaveVocab = useCallback(
    async (item: ContextVocabItem): Promise<SaveOutcome> => {
      if (material === undefined) {
        return { ok: false, message: '当前没有可保存的资料' };
      }
      const outcome = await saveMaterial(upsertContextVocab(material, item));
      return { ok: outcome.ok, message: outcome.message };
    },
    [material, saveMaterial],
  );
  const handleUpdateBlock = useCallback(
    async (next: Block): Promise<void> => {
      const outcome = await saveBlock(next);
      if (!outcome.ok) {
        actions.notify(outcome.message);
        // Plugins (audio binding, calibration) must see the failure so they keep
        // the previous persisted value and never present an unsaved draft as saved.
        throw new Error(outcome.message);
      }
    },
    [actions, saveBlock],
  );

  if (material === undefined) {
    return (
      <main data-testid="teach-page" className="min-h-screen bg-slate-50 text-slate-900">
        <div
          data-testid="teach-empty"
          className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center"
        >
          <h1 className="text-xl font-semibold text-slate-800">暂无可讲评的资料</h1>
          <p className="text-sm text-slate-500">
            请先在资料库导入或选择一份资料，再回到讲评台。
          </p>
          <button
            type="button"
            data-testid="teach-back"
            onClick={handleBack}
            className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            ← 返回资料库
          </button>
        </div>
      </main>
    );
  }

  const providerKey = `${currentClassId ?? 'no-class'}:${material.id}`;

  return (
    <AnnotationProvider
      storage={storage}
      classId={currentClassId}
      materialId={material.id}
      reloadKey={material.updatedAt}
    >
    <main
      data-testid="teach-page"
      data-material-id={material.id}
      data-class-id={currentClassId ?? ''}
      data-stage-mode={stageMode}
      className="min-h-screen bg-slate-100 pb-24 text-slate-900"
    >
      <TeachTopbar
        material={material}
        activeBlockId={activeBlock?.id ?? null}
        passageFontSize={passageFontSize}
        questionFontSize={questionFontSize}
        showTranslation={showTranslation}
        onlyDifficult={onlyDifficult}
        showContextVocabMarks={showContextVocabMarks}
        stageMode={stageMode}
        isFullscreen={isFullscreen}
        memoryCallbackCount={memoryCallbackCount}
        memoryCallbackOpen={memoryCallbackOpen}
        whiteboardActive={whiteboardOpen}
        onBack={handleBack}
        onToggleMemoryCallback={() => setMemoryCallbackOpen((open) => !open)}
        onOpenHandout={() => setHandoutOpen(true)}
        onSelectBlock={handleSelectBlock}
        onToggleOnlyDifficult={toggleOnlyDifficult}
        onPassageFontDecrease={handlePassageFontDecrease}
        onPassageFontIncrease={handlePassageFontIncrease}
        onQuestionFontDecrease={handleQuestionFontDecrease}
        onQuestionFontIncrease={handleQuestionFontIncrease}
        onToggleBigScreenFont={handleToggleBigScreenFont}
        onToggleContextVocabMarks={toggleContextVocabMarks}
        onToggleTranslation={toggleTranslation}
        onToggleFullscreen={toggleFullscreen}
        onToggleStageMode={handleToggleStageMode}
        onToggleWhiteboard={() => setWhiteboardOpen((open) => !open)}
        onOpenBlocksDrawer={() =>
          setOpenDrawer((current) => (current === 'blocks' ? null : 'blocks'))
        }
      />

      {memoryCallbackOpen && memoryCallback !== null && memoryCallbackCount > 0 ? (
        <MemoryCallbackPanel
          result={memoryCallback}
          onClose={() => setMemoryCallbackOpen(false)}
        />
      ) : null}

      {actions.notice !== null ? (
        <div
          data-testid="teach-notice"
          role="alert"
          className="mt-3 flex w-full items-center gap-3 border-y border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 lg:px-5"
        >
          <span className="flex-1">{actions.notice}</span>
          <button
            type="button"
            data-testid="teach-notice-dismiss"
            onClick={actions.dismissNotice}
            className="rounded px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            关闭
          </button>
        </div>
      ) : null}

      <div
        data-testid="teach-content"
        className="w-full max-w-none px-3 py-4 pb-24 lg:px-5"
        style={{
          paddingBottom:
            'calc(var(--lexi-stage-bar-h, 4.5rem) + var(--lexi-bottom-dock-h, 0px) + 1.5rem)',
        }}
      >
        <MediaAssetProvider storage={storage} materialId={material.id}>
        {stageMode === 'prep' ? (
          <PrepPanel
            key={`${material.id}:${activeBlock?.id ?? 'none'}`}
            material={material}
            block={activeBlock}
            plugin={plugin}
            onSaveBlock={actions.saveBlockEdit}
            onSaveMaterial={actions.saveMaterialEdit}
            onApplyAccuracy={actions.applyAccuracy}
            onSelectBlock={handleSelectBlock}
          />
        ) : null}

        <WordEngineProvider
          key={providerKey}
          storage={storage}
          classId={currentClassId ?? ''}
          materialId={material.id}
          contextVocab={material.contextVocab}
          highlightContextVocab={showContextVocabMarks}
          onSaveContextVocab={stageMode === 'prep' ? handleSaveVocab : undefined}
          enabled={currentClassId !== null}
          blockId={activeBlock?.id}
          uiScale={readerScale(questionFontSize)}
        >
          <PhraseCollector enabled={stageMode === 'prep'} onSave={handleSavePhrase}>
            <ClassCorpusProvider storage={storage} classId={currentClassId}>
              <TeachReader
                block={activeBlock}
                plugin={plugin}
                passageFontSize={passageFontSize}
                questionFontSize={questionFontSize}
                stageMode={stageMode}
                showTranslation={showTranslation}
                onlyDifficult={onlyDifficult}
                questionResults={questionResults}
                onRateQuestion={actions.rateQuestion}
                spotlight={snapshot}
                onSpotlightJump={handleSpotlightJump}
                onUpdateBlock={handleUpdateBlock}
                columnView={stageMode === 'teach' && supportsColumnView ? columnView : undefined}
                onColumnViewChange={setColumnView}
              />
            </ClassCorpusProvider>
          </PhraseCollector>
        </WordEngineProvider>
        </MediaAssetProvider>
      </div>

      {stageMode === 'teach' ? (
        <TeachBottomDock
          material={material}
          activeBlockId={activeBlock?.id ?? null}
          openDrawer={openDrawer}
          onOpenDrawerChange={setOpenDrawer}
          supportsColumnView={supportsColumnView}
          columnView={columnView}
          onColumnViewChange={setColumnView}
          snapshot={snapshot}
          activeHasEvidence={activeHasEvidence}
          onPrev={prev}
          onNext={next}
          onToggleEvidence={() => {
            if (columnView === 'questions') setColumnView('both');
            toggleEvidence();
          }}
          onToggleAnswer={toggleAnswer}
          onClear={clearFocus}
          passageFontSize={passageFontSize}
          questionFontSize={questionFontSize}
          showTranslation={showTranslation}
          onlyDifficult={onlyDifficult}
          showContextVocabMarks={showContextVocabMarks}
          isFullscreen={isFullscreen}
          whiteboardActive={whiteboardOpen}
          onSelectBlock={handleSelectBlock}
          onToggleOnlyDifficult={toggleOnlyDifficult}
          onPassageFontDecrease={handlePassageFontDecrease}
          onPassageFontIncrease={handlePassageFontIncrease}
          onQuestionFontDecrease={handleQuestionFontDecrease}
          onQuestionFontIncrease={handleQuestionFontIncrease}
          onToggleBigScreenFont={handleToggleBigScreenFont}
          onToggleContextVocabMarks={toggleContextVocabMarks}
          onToggleTranslation={toggleTranslation}
          onToggleFullscreen={toggleFullscreen}
          onOpenHandout={() => setHandoutOpen(true)}
          onToggleWhiteboard={() => setWhiteboardOpen((open) => !open)}
        />
      ) : null}

      {whiteboardOpen ? (
        <WhiteboardOverlay onExit={() => setWhiteboardOpen(false)} />
      ) : null}

      {handoutOpen ? (
        <ReviewHandoutModal
          material={material}
          classId={currentClassId}
          onClose={() => setHandoutOpen(false)}
        />
      ) : null}
    </main>
    </AnnotationProvider>
  );
}
