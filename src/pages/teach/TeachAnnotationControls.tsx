import type { ReactNode } from 'react';
import type { AnnotationColor, AnnotationStyle, useAnnotations } from '../../shared/annotation';

export const ANNOTATION_STYLES: readonly { value: AnnotationStyle; label: string }[] = [
  { value: 'highlight', label: '高亮' },
  { value: 'underline', label: '下划线' },
  { value: 'wavy', label: '波浪线' },
];

export const ANNOTATION_COLORS: readonly {
  value: AnnotationColor;
  label: string;
  swatch: string;
}[] = [
  { value: 'yellow', label: '黄', swatch: 'bg-yellow-300 border-yellow-500' },
  { value: 'red', label: '红', swatch: 'bg-red-300 border-red-500' },
  { value: 'green', label: '绿', swatch: 'bg-emerald-300 border-emerald-500' },
  { value: 'blue', label: '蓝', swatch: 'bg-sky-300 border-sky-500' },
];

export interface TeachAnnotationControlsProps {
  annotation: NonNullable<ReturnType<typeof useAnnotations>>;
  /** Compact inline row (prep topbar) or touch-friendly floating panel (teach side dock). */
  layout?: 'row' | 'panel';
}

export function TeachAnnotationControls({
  annotation,
  layout = 'row',
}: TeachAnnotationControlsProps): ReactNode {
  if (layout === 'panel') {
    return (
      <div
        data-testid="annotation-controls"
        className="flex w-[196px] flex-col gap-2 rounded-2xl border border-sky-200 bg-white/95 p-3 shadow-lg backdrop-blur"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-sky-900">正文批注工具</span>
          <button
            type="button"
            data-testid="annotation-close"
            onClick={() => annotation.setTool('off')}
            title="关闭批注工具"
            className="min-h-[28px] rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            关闭
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {ANNOTATION_STYLES.map((style) => (
            <button
              key={style.value}
              type="button"
              data-testid={`annotation-style-${style.value}`}
              aria-pressed={annotation.tool === style.value}
              onClick={() => annotation.setTool(style.value)}
              className={[
                'min-h-[36px] rounded-lg px-1.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
                annotation.tool === style.value
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100',
              ].join(' ')}
            >
              {style.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between px-1">
          {ANNOTATION_COLORS.map((color) => (
            <button
              key={color.value}
              type="button"
              data-testid={`annotation-color-${color.value}`}
              aria-label={`批注颜色：${color.label}`}
              aria-pressed={annotation.color === color.value}
              title={color.label}
              onClick={() => annotation.setColor(color.value)}
              className={[
                'h-6 w-6 rounded-full border focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
                color.swatch,
                annotation.color === color.value ? 'ring-2 ring-sky-500 ring-offset-1' : '',
              ].join(' ')}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="annotation-controls"
      className="flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1 py-0.5"
    >
      {ANNOTATION_STYLES.map((style) => (
        <button
          key={style.value}
          type="button"
          data-testid={`annotation-style-${style.value}`}
          aria-pressed={annotation.tool === style.value}
          onClick={() => annotation.setTool(style.value)}
          className={[
            'rounded px-1.5 py-0.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
            annotation.tool === style.value
              ? 'bg-sky-600 text-white'
              : 'bg-white text-slate-700 hover:bg-slate-50',
          ].join(' ')}
        >
          {style.label}
        </button>
      ))}
      {ANNOTATION_COLORS.map((color) => (
        <button
          key={color.value}
          type="button"
          data-testid={`annotation-color-${color.value}`}
          aria-label={`批注颜色：${color.label}`}
          aria-pressed={annotation.color === color.value}
          title={color.label}
          onClick={() => annotation.setColor(color.value)}
          className={[
            'h-4 w-4 rounded-full border focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400',
            color.swatch,
            annotation.color === color.value ? 'ring-2 ring-sky-500' : '',
          ].join(' ')}
        />
      ))}
      <button
        type="button"
        data-testid="annotation-close"
        onClick={() => annotation.setTool('off')}
        title="关闭批注工具"
        className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-600 hover:bg-slate-50"
      >
        关闭
      </button>
    </div>
  );
}
