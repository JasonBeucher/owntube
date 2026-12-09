import * as SecureStore from "expo-secure-store";

// expo-secure-store is the only persistent store bundled in the APK; adding
// AsyncStorage would need a native rebuild for a handful of small values.
// Values must stay under the platform's ~2KB limit.

export function readString(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key).catch(() => null);
}

export function writeString(key: string, value: string): Promise<void> {
  return SecureStore.setItemAsync(key, value);
}

export function removeKey(key: string): Promise<void> {
  return SecureStore.deleteItemAsync(key).catch(() => undefined);
}

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await readString(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): Promise<void> {
  return writeString(key, JSON.stringify(value));
}
