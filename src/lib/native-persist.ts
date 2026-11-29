import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import type { AppData } from '../types';

export const NATIVE_SAVED_AT_KEY = 'focushero.savedAt.v1';
const NATIVE_FILE = 'focushero-data.json';
const ENVELOPE_VERSION = 1;

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function looksLikeData(value: unknown): value is AppData {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<AppData>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.activities) &&
    Array.isArray(candidate.targets) &&
    Array.isArray(candidate.entries) &&
    Array.isArray(candidate.timers) &&
    Array.isArray(candidate.reviews) &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null
  );
}

export async function readNativeSnapshot(): Promise<{ savedAt: number; data: AppData } | null> {
  if (!isNativeApp()) return null;
  try {
    const result = await Filesystem.readFile({
      path: NATIVE_FILE,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    if (typeof result.data !== 'string') return null;
    const parsed: unknown = JSON.parse(result.data);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const envelope = parsed as { envelope?: unknown; savedAt?: unknown; data?: unknown };
    if (
      envelope.envelope !== ENVELOPE_VERSION ||
      typeof envelope.savedAt !== 'number' ||
      !looksLikeData(envelope.data)
    ) {
      return null;
    }
    return { savedAt: envelope.savedAt, data: envelope.data };
  } catch {
    return null;
  }
}

let writeChain: Promise<void> = Promise.resolve();

/**
 * WebView localStorage can sit in memory for several seconds before Android
 * flushes it. Mirror every commit to a real file so a kill cannot lose data.
 */
export function mirrorNativeSnapshot(data: AppData, savedAt: number): void {
  if (!isNativeApp()) return;
  const payload = JSON.stringify({ envelope: ENVELOPE_VERSION, savedAt, data });
  writeChain = writeChain
    .then(() =>
      Filesystem.writeFile({
        path: NATIVE_FILE,
        data: payload,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
        recursive: true,
      }),
    )
    .then(() => undefined)
    .catch(() => undefined);
}
