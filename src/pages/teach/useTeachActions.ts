/**
 * Writes made from the teaching stage: per-question difficulty ratings,
 * pasted accuracy lists, and quick-edit saves.
 *
 * Everything goes through `IStorageAdapter`, then refreshes the in-memory
 * store / question-result map from the real persisted record. Parser and
 * validation failures are reported as data (never thrown); only the rating
 * path needs a page-level notice because its trigger is a single click.
 */
import { useCallback, useRef, useState } from 'react';
import { CURRENT_SCHEMA_VERSION, MaterialSchema } from '../../core/schema';
import type { Block, KnowledgeTag, Material } from '../../core/schema';
import type { RateQuestionHandler } from '../../core/registry/step-types';
import { parseAccuracyText } from '../../core/services/ingest/accuracy-parser';
import type { AccuracyRow } from '../../core/services/ingest/accuracy-parser';
import type { IStorageAdapter, QuestionResultEvent } from '../../core/storage/adapter';
import { useAppStore } from '../../app/useAppStore';
import { indexQuestionsByNumber, normalizeQuestionNumber } from './question-index';
import { rebaseAnnotationsForMaterialEdit } from '../../core/services/annotation/rebase';

/**
 * After a successful material save, move paragraph annotations (all classes)
 * so they stay on the same words. A failure here never undoes the save; it is
 * reported so the teacher knows some marks may need re-checking.
 */
async function syncAnnotations(
  storage: IStorageAdapter,
  previous: Material,
  next: Material,
): Promise<string> {
  try {
    const plan = await rebaseAnnotationsForMaterialEdit(storage, previous, next);
    return plan.deletions.length > 0
      ? `；${plan.deletions.length} 处批注所标的文字已被改写，已移除`
      : '';
  } catch (cause) {
    return `；批注位置同步失败（${messageOf(cause)}），请检查本段批注`;
  }
}

export interface SaveOutcome {
  ok: boolean;
  message: string;
}

export interface AccuracyOutcome {
  ok: boolean;
  message: string;
  matched: number;
  unmatched: string[];
}

export interface TeachActionsOptions {
  storage: IStorageAdapter;
  material: Material | undefined;
  classId: string | null;
  block: Block | undefined;
  refreshQuestionResults: () => void;
}

export interface TeachActions {
  /** Non-blocking page notice (rating save failures). */
  notice: string | null;
  dismissNotice: () => void;
  /** Surface a page-level failure notice (plugin in-place saves). */
  notify: (message: string) => void;
  rateQuestion: RateQuestionHandler;
  saveBlockEdit: (nextBlock: Block) => Promise<SaveOutcome>;
  saveMaterialEdit: (nextMaterial: Material) => Promise<SaveOutcome>;
  applyAccuracy: (text: string) => Promise<AccuracyOutcome>;
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function questionResultId(
  classId: string,
  materialId: string,
  blockId: string,
  questionId: string,
): string {
  return `qr-${classId}-${materialId}-${blockId}-${questionId}`;
}

export function useTeachActions({
  storage,
  material,
  classId,
  block,
  refreshQuestionResults,
}: TeachActionsOptions): TeachActions {
  const upsertMaterial = useAppStore((state) => state.upsertMaterial);
  const [notice, setNotice] = useState<string | null>(null);
  const lastStampRef = useRef(0);

  const dismissNotice = useCallback((): void => {
    setNotice(null);
  }, []);

  const nextTimestamp = useCallback((): number => {
    const stamp = Math.max(Date.now(), lastStampRef.current + 1);
    lastStampRef.current = stamp;
    return stamp;
  }, []);

  const rateQuestion = useCallback<RateQuestionHandler>(
    (questionId, questionNumber, knowledgeTag, difficulty) => {
      if (classId === null || material === undefined || block === undefined) {
        setNotice('请先选择班级与资料，再为题目评级');
        return;
      }
      const event: QuestionResultEvent = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: questionResultId(classId, material.id, block.id, questionId),
        type: 'QUESTION_RESULT',
        classId,
        materialId: material.id,
        blockId: block.id,
        questionId,
        questionNumber,
        knowledgeTag,
        difficulty,
        updatedAt: nextTimestamp(),
      };
      void storage
        .upsertQuestionResult(event)
        .then(() => {
          setNotice(null);
          refreshQuestionResults();
        })
        .catch((cause: unknown) => {
          setNotice(`评级保存失败：${messageOf(cause)}`);
        });
    },
    [block, classId, material, nextTimestamp, refreshQuestionResults, storage],
  );

  const saveBlockEdit = useCallback(
    async (nextBlock: Block): Promise<SaveOutcome> => {
      if (material === undefined) {
        return { ok: false, message: '保存失败：当前没有可保存的资料' };
      }
      if (!material.blocks.some((item) => item.id === nextBlock.id)) {
        return { ok: false, message: `保存失败：题块 ${nextBlock.id} 不属于当前资料` };
      }
      const candidate: Material = {
        ...material,
        blocks: material.blocks.map((item) => (item.id === nextBlock.id ? nextBlock : item)),
        updatedAt: Math.max(Date.now(), material.updatedAt + 1),
      };
      const parsed = MaterialSchema.safeParse(candidate);
      if (!parsed.success) {
        const details = parsed.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join('.') || '题块'}: ${issue.message}`)
          .join('；');
        return { ok: false, message: `保存失败：${details}` };
      }
      try {
        await storage.saveMaterial(parsed.data);
        const annotationNote = await syncAnnotations(storage, material, parsed.data);
        upsertMaterial(parsed.data);
        refreshQuestionResults();
        return { ok: true, message: `已保存修改${annotationNote}` };
      } catch (cause) {
        return { ok: false, message: `保存失败：${messageOf(cause)}` };
      }
    },
    [material, refreshQuestionResults, storage, upsertMaterial],
  );

  const saveMaterialEdit = useCallback(
    async (nextMaterial: Material): Promise<SaveOutcome> => {
      if (material === undefined) {
        return { ok: false, message: '保存失败：当前没有可保存的资料' };
      }
      if (nextMaterial.id !== material.id) {
        return { ok: false, message: '保存失败：资料标识不一致' };
      }
      const candidate: Material = {
        ...nextMaterial,
        updatedAt: Math.max(Date.now(), material.updatedAt + 1),
      };
      const parsed = MaterialSchema.safeParse(candidate);
      if (!parsed.success) {
        const details = parsed.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join('.') || '资料'}: ${issue.message}`)
          .join('；');
        return { ok: false, message: `保存失败：${details}` };
      }
      try {
        await storage.saveMaterial(parsed.data);
        const annotationNote = await syncAnnotations(storage, material, parsed.data);
        upsertMaterial(parsed.data);
        refreshQuestionResults();
        return { ok: true, message: `已保存修改${annotationNote}` };
      } catch (cause) {
        return { ok: false, message: `保存失败：${messageOf(cause)}` };
      }
    },
    [material, refreshQuestionResults, storage, upsertMaterial],
  );

  const applyAccuracy = useCallback(
    async (text: string): Promise<AccuracyOutcome> => {
      if (classId === null || material === undefined || block === undefined) {
        return { ok: false, message: '请先选择班级与资料，再应用得分率', matched: 0, unmatched: [] };
      }
      const rows = parseAccuracyText(text);
      if (rows.length === 0) {
        return {
          ok: false,
          message:
            '未识别到得分率（匹配 0 题 / 共解析 0 条），请按「题号 得分率」格式粘贴，例如：21 45%',
          matched: 0,
          unmatched: [],
        };
      }
      const byNumber = indexQuestionsByNumber(block);
      const matched: Array<{
        row: AccuracyRow;
        questionId: string;
        number: string;
        knowledgeTag: KnowledgeTag;
      }> = [];
      const unmatched: string[] = [];
      for (const row of rows) {
        const located = byNumber.get(normalizeQuestionNumber(row.questionNumber));
        if (located === undefined) {
          unmatched.push(row.questionNumber.trim());
        } else {
          matched.push({
            row,
            questionId: located.questionId,
            number: located.number,
            knowledgeTag: located.knowledgeTag,
          });
        }
      }
      const counts = `匹配 ${matched.length} 题 / 共解析 ${rows.length} 条`;
      if (matched.length === 0) {
        return {
          ok: false,
          message: `${counts}；没有与当前题块匹配的题号：${unmatched.join('、')}`,
          matched: 0,
          unmatched,
        };
      }
      try {
        for (const item of matched) {
          const event: QuestionResultEvent = {
            schemaVersion: CURRENT_SCHEMA_VERSION,
            id: questionResultId(classId, material.id, block.id, item.questionId),
            type: 'QUESTION_RESULT',
            classId,
            materialId: material.id,
            blockId: block.id,
            questionId: item.questionId,
            questionNumber: item.number,
            knowledgeTag: item.knowledgeTag,
            difficulty: item.row.difficulty,
            accuracyRate: item.row.accuracyRate,
            updatedAt: nextTimestamp(),
          };
          await storage.upsertQuestionResult(event);
        }
        refreshQuestionResults();
        const unmatchedNote = unmatched.length > 0 ? `；未匹配题号：${unmatched.join('、')}` : '';
        return {
          ok: true,
          message: `${counts}${unmatchedNote}`,
          matched: matched.length,
          unmatched,
        };
      } catch (cause) {
        refreshQuestionResults();
        return {
          ok: false,
          message: `保存得分率失败：${messageOf(cause)}`,
          matched: 0,
          unmatched,
        };
      }
    },
    [block, classId, material, nextTimestamp, refreshQuestionResults, storage],
  );

  return { notice, dismissNotice, notify: setNotice, rateQuestion, saveBlockEdit, saveMaterialEdit, applyAccuracy };
}
