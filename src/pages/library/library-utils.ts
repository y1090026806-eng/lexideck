import { blockRegistry } from '../../core/registry';
import type { Material } from '../../core/schema';
import { SOURCE_FILTER_OPTIONS } from '../shared/material-labels';
import type { SourceFilterValue } from '../shared/material-labels';

export interface LibraryFilterState {
  keyword: string;
  sourceFilter: SourceFilterValue;
}

/**
 * Pure library filter: `sourceType` matches exactly, the trimmed keyword
 * matches the title or any tag (case-insensitive, substring).
 */
export function filterMaterials(
  materials: readonly Material[],
  state: LibraryFilterState,
): Material[] {
  const keyword = state.keyword.trim().toLowerCase();
  return materials.filter((material) => {
    if (state.sourceFilter !== 'all' && material.sourceType !== state.sourceFilter) {
      return false;
    }
    if (keyword === '') {
      return true;
    }
    const titleMatches = material.title.toLowerCase().includes(keyword);
    const tagMatches = material.tags.some((tag) => tag.toLowerCase().includes(keyword));
    return titleMatches || tagMatches;
  });
}

export function isFilterActive(state: LibraryFilterState): boolean {
  return state.keyword.trim() !== '' || state.sourceFilter !== 'all';
}

/** Resolve a raw `<select>` value back to a known source filter. */
export function parseSourceFilter(value: string): SourceFilterValue {
  return SOURCE_FILTER_OPTIONS.find((option) => option.value === value)?.value ?? 'all';
}

export function sourceFilterLabel(value: SourceFilterValue): string {
  return SOURCE_FILTER_OPTIONS.find((option) => option.value === value)?.label ?? '全部';
}

/**
 * Distinct plugin display names for the material's blocks; block types that
 * are not registered fall back to the raw type so nothing is silently hidden.
 */
export function materialBlockLabels(material: Material): string[] {
  const labels: string[] = [];
  for (const block of material.blocks) {
    const label = blockRegistry.get(block.type)?.displayName ?? block.type;
    if (!labels.includes(label)) {
      labels.push(label);
    }
  }
  return labels;
}
