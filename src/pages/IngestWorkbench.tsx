import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, ClipboardPaste, FileText, PlugZap } from 'lucide-react';
import { useAppStore } from '../app/useAppStore';
import type { IngestTab } from '../app/useAppStore';
import { useStorage } from '../app/storage-context';
import type { Material } from '../core/schema';
import { MediaAssetProvider } from '../shared/audio-player';
import { AiImportPanel } from './ingest/AiImportPanel';
import { ApiImportPanel } from './ingest/ApiImportPanel';
import { formatFileMeta } from './ingest/JsonFileDropzone';
import type { JsonFileInfo } from './ingest/JsonFileDropzone';
import { QuickEditWorkbench } from './ingest/QuickEditWorkbench';
import { QuickPastePanel } from './ingest/QuickPastePanel';

interface TabDefinition {
  id: IngestTab;
  label: string;
  hint: string;
  icon: ReactNode;
}

const TABS: readonly TabDefinition[] = [
  {
    id: 'ai',
    label: '免费 AI 精讲轨',
    hint: '复制提示词 → 粘贴 AI 返回的 JSON',
    icon: <ClipboardPaste size={15} aria-hidden="true" />,
  },
  {
    id: 'quick',
    label: '极速贴文轨',
    hint: '30 秒建课，纯本地按空行分段',
    icon: <FileText size={15} aria-hidden="true" />,
  },
  {
    id: 'api',
    label: 'API 直连',
    hint: '自备 API Key，拍照 / PDF 解析',
    icon: <PlugZap size={15} aria-hidden="true" />,
  },
];

interface DraftState {
  material: Material;
  warnings: string[];
  origin: 'ai' | 'quick';
  revision: number;
  /** 本地文件来源（仅 JSON/TXT 上传轨）；在快校台顶部保留文件名与大小。 */
  sourceFile?: JsonFileInfo;
}

const BACK_BUTTON =
  'inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';

/**
 * Ingest workbench: two free tracks (AI paste / quick paste) plus an honest
 * placeholder for the v0.2 BYOK API track. AI and quick-edit materials always
 * pass through the 1-minute quick-edit workbench before being saved.
 */
export function IngestWorkbench(): ReactNode {
  const storage = useStorage();
  const ingestTab = useAppStore((state) => state.ingestTab);
  const setIngestTab = useAppStore((state) => state.setIngestTab);
  const openLibrary = useAppStore((state) => state.openLibrary);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const revisionRef = useRef(0);

  const openDraft = (
    material: Material,
    warnings: string[],
    origin: 'ai' | 'quick',
    sourceFile?: JsonFileInfo,
  ): void => {
    revisionRef.current += 1;
    setDraft({ material, warnings, origin, revision: revisionRef.current, sourceFile });
  };

  /**
   * Best-effort cleanup for an unsaved draft: uploads made in quick-edit are
   * already in media_assets, so abandoning the draft must not leave orphans.
   * Saved materials are skipped (their assets now belong to the library item).
   */
  const discardDraft = async (): Promise<void> => {
    const current = draft;
    setDraft(null);
    if (current === null) return;
    try {
      if ((await storage.getMaterial(current.material.id)) !== undefined) return;
      const assets = await storage.listMediaByMaterial(current.material.id);
      await Promise.all(assets.map((asset) => storage.deleteMediaAsset(asset.id)));
    } catch {
      // Leaving the draft screen must never be blocked by a cleanup failure.
    }
  };

  const handleBack = (): void => {
    void discardDraft();
    openLibrary();
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" data-testid="ingest-back" onClick={handleBack} className={BACK_BUTTON}>
              <ArrowLeft size={16} aria-hidden="true" />
              返回资料库
            </button>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">导入工作台</h1>
              <p className="text-xs text-slate-500">
                双轨录入：免费 AI 粘贴轨（默认）或极速贴文轨；导入后先过 1 分钟快校台，再开始讲评。
              </p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">
            本地优先 · 不联网
          </span>
        </div>
      </header>

      <main
        data-testid="ingest-page"
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6"
      >
        {draft !== null ? (
          <>
            {draft.sourceFile !== undefined ? (
              <p
                data-testid="json-file-meta"
                className="mb-3 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800"
              >
                已读取文件：{formatFileMeta(draft.sourceFile)}
              </p>
            ) : null}
            <MediaAssetProvider
              key={draft.revision}
              storage={storage}
              materialId={draft.material.id}
            >
              <QuickEditWorkbench
                key={draft.revision}
                initialMaterial={draft.material}
                warnings={draft.warnings}
                origin={draft.origin}
                onFinished={() => {
                  void discardDraft();
                }}
              />
            </MediaAssetProvider>
          </>
        ) : (
          <>
            <div
              role="tablist"
              aria-label="导入方式"
              className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-sm sm:grid-cols-3"
            >
              {TABS.map((tab) => {
                const active = tab.id === ingestTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`ingest-tab-${tab.id}`}
                    data-testid={`ingest-tab-${tab.id}`}
                    aria-selected={active}
                    aria-controls={`ingest-panel-${tab.id}`}
                    tabIndex={active ? 0 : -1}
                    onClick={() => setIngestTab(tab.id)}
                    className={
                      active
                        ? 'flex flex-col items-start gap-0.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-left shadow-sm transition-colors'
                        : 'flex flex-col items-start gap-0.5 rounded-xl border border-transparent px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50'
                    }
                  >
                    <span
                      className={
                        active
                          ? 'flex items-center gap-1.5 text-sm font-semibold text-sky-700'
                          : 'flex items-center gap-1.5 text-sm font-medium text-slate-700'
                      }
                    >
                      {tab.icon}
                      {tab.label}
                    </span>
                    <span className="text-[11px] text-slate-500">{tab.hint}</span>
                  </button>
                );
              })}
            </div>
            <section
              role="tabpanel"
              id={`ingest-panel-${ingestTab}`}
              aria-labelledby={`ingest-tab-${ingestTab}`}
              data-testid={`ingest-panel-${ingestTab}`}
              className="mt-4"
            >
              {ingestTab === 'ai' ? (
                <AiImportPanel
                  onParsed={(material, warnings, sourceFile) =>
                    openDraft(material, warnings, 'ai', sourceFile)
                  }
                />
              ) : null}
              {ingestTab === 'quick' ? (
                <QuickPastePanel onEdit={(material) => openDraft(material, [], 'quick')} />
              ) : null}
              {ingestTab === 'api' ? (
                <ApiImportPanel
                  onSelectTab={(tab) => setIngestTab(tab)}
                  onParsed={(material, warnings) => openDraft(material, warnings, 'ai')}
                />
              ) : null}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
