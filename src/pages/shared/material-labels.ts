import type { Material } from '../../core/schema';

export type SourceType = Material['sourceType'];

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  newspaper: '报纸',
  exam: '试卷',
  workbook: '练习册',
  custom: '自定义',
};

export type SourceFilterValue = 'all' | SourceType;

export const SOURCE_FILTER_OPTIONS: ReadonlyArray<{
  value: SourceFilterValue;
  label: string;
}> = [
  { value: 'all', label: '全部' },
  { value: 'newspaper', label: '报纸' },
  { value: 'exam', label: '试卷' },
  { value: 'workbook', label: '练习册' },
  { value: 'custom', label: '自定义' },
];

/** Format a timestamp for card metadata without depending on a locale bundle. */
export function formatUpdatedAt(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return '时间未知';
  }
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}
