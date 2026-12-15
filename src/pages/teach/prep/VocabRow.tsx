import { Trash2 } from 'lucide-react';
import {
  CARD_CLASS,
  DANGER_BUTTON,
  FIELD_LABEL_CLASS,
  INPUT_CLASS,
} from './styles';
import type { VocabDraft, VocabTextField } from './vocab-draft';

export interface VocabRowProps {
  draft: VocabDraft;
  index: number;
  saving: boolean;
  onWord: (index: number, value: string) => void;
  onText: (index: number, field: VocabTextField, value: string) => void;
  onFamiliar: (index: number, value: boolean) => void;
  onRemove: (index: number) => void;
}

/** One editable `contextVocab` row: word/lemma/phonetic/pos/meaning/note/familiar. */
export function VocabRow({
  draft,
  index,
  saving,
  onWord,
  onText,
  onFamiliar,
  onRemove,
}: VocabRowProps) {
  const row = index + 1;
  return (
    <li data-testid={`context-vocab-${index}`} className={CARD_CLASS}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">词条 {row}</span>
        <button
          type="button"
          data-testid={`remove-context-vocab-${index}`}
          aria-label={`删除第 ${row} 个词条`}
          onClick={() => onRemove(index)}
          disabled={saving}
          className={DANGER_BUTTON}
        >
          <Trash2 className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
          删除
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>单词</span>
          <input
            data-testid={`context-word-${index}`}
            aria-label={`第 ${row} 个词条的单词`}
            value={draft.word}
            onChange={(event) => onWord(index, event.target.value)}
            placeholder="confident"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>lemma</span>
          <input
            data-testid={`context-lemma-${index}`}
            aria-label={`第 ${row} 个词条的 lemma`}
            value={draft.lemma}
            onChange={(event) => onText(index, 'lemma', event.target.value)}
            placeholder="小写，留空自动取单词小写"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>音标</span>
          <input
            data-testid={`context-phonetic-${index}`}
            aria-label={`第 ${row} 个词条的音标`}
            value={draft.phonetic}
            onChange={(event) => onText(index, 'phonetic', event.target.value)}
            placeholder="/ˈkɒnfɪdənt/"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>词性</span>
          <input
            data-testid={`context-pos-${index}`}
            aria-label={`第 ${row} 个词条的词性`}
            value={draft.pos}
            onChange={(event) => onText(index, 'pos', event.target.value)}
            placeholder="adj."
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>语境义（必填）</span>
          <input
            data-testid={`context-meaning-${index}`}
            aria-label={`第 ${row} 个词条的语境义`}
            value={draft.contextMeaning}
            onChange={(event) => onText(index, 'contextMeaning', event.target.value)}
            placeholder="本文中的意思，如：自信的"
            className={INPUT_CLASS}
          />
        </label>
        <label className="block">
          <span className={FIELD_LABEL_CLASS}>备注</span>
          <input
            data-testid={`context-note-${index}`}
            aria-label={`第 ${row} 个词条的备注`}
            value={draft.note}
            onChange={(event) => onText(index, 'note', event.target.value)}
            placeholder="可选：易错点、搭配或提醒"
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <label className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-600">
        <input
          type="checkbox"
          data-testid={`context-familiar-${index}`}
          aria-label={`第 ${row} 个词条是否为熟词新义`}
          checked={draft.isFamiliarWordNewMeaning}
          onChange={(event) => onFamiliar(index, event.target.checked)}
          className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-400"
        />
        <span>熟词新义</span>
      </label>
    </li>
  );
}
