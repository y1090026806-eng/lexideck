import type { ClassProfile, Material } from '../core/schema';
import { registerCoreBlocks } from '../blocks';
import type { IStorageAdapter } from '../core/storage/adapter';
import { seedInitialData } from '../core/storage/seed';

export interface BootstrapResult {
  /** `true` only when this bootstrap created the demo class + material. */
  seeded: boolean;
  classes: ClassProfile[];
  materials: Material[];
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
    const { seeded } = await seedInitialData(storage);
    const [classes, materials] = await Promise.all([
      storage.listClasses(),
      storage.listMaterials(),
    ]);
    return { seeded, classes, materials };
  })();
  inFlight.set(storage, pending);
  pending.catch(() => {
    if (inFlight.get(storage) === pending) {
      inFlight.delete(storage);
    }
  });
  return pending;
}
