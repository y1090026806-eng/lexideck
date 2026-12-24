import type { ClassProfile, Material } from '../core/schema';
import { registerCoreBlocks } from '../blocks';
import type { IStorageAdapter } from '../core/storage/adapter';
import { seedInitialData } from '../core/storage/seed';
import { getStorageHealth } from '../core/services/storage-health/persistence';
import { FONT_PREFS_META_KEY, parseFontPrefs } from './font-settings';
import type { FontPrefs } from './font-settings';

export interface BootstrapResult {
  /** `true` only when this bootstrap created the demo class + material. */
  seeded: boolean;
  classes: ClassProfile[];
  materials: Material[];
  /** Teacher's last font sizes, or `null` for defaults / unreadable prefs. */
  fontPrefs: FontPrefs | null;
}

/**
 * Module-level single-flight registry keyed by storage adapter.
 *
 * React 18 `<StrictMode>` invokes mount effects twice in development, so two
 * bootstrap calls can overlap for the same adapter. Sharing the pending promise
 * guarantees `registerCoreBlocks()` + seeding run once; the settled result is
 * cached as well, making repeated calls idempotent. A rejected promise is
 * removed so a retry (the error screen's button) can attempt bootstrap again.
 * Different adapters (tests, isolated databases) never share a promise.
 */
const inFlight = new WeakMap<IStorageAdapter, Promise<BootstrapResult>>();

export function bootstrapApp(storage: IStorageAdapter): Promise<BootstrapResult> {
  const existing = inFlight.get(storage);
  if (existing !== undefined) {
    return existing;
  }
  const pending = (async (): Promise<BootstrapResult> => {
    registerCoreBlocks();
    // Ask the browser not to evict IndexedDB under storage pressure. Never
    // blocks or fails boot; the analytics page shows the honest result.
    void getStorageHealth();
    const { seeded } = await seedInitialData(storage);
    const [classes, materials, rawFontPrefs] = await Promise.all([
      storage.listClasses(),
      storage.listMaterials(),
      // UI preference only: a failed read must never block boot.
      storage.getMeta?.(FONT_PREFS_META_KEY).catch(() => undefined),
    ]);
    return { seeded, classes, materials, fontPrefs: parseFontPrefs(rawFontPrefs) };
  })();
  inFlight.set(storage, pending);
  pending.catch(() => {
    if (inFlight.get(storage) === pending) {
      inFlight.delete(storage);
    }
  });
  return pending;
}
