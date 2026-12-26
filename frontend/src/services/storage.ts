import { Platform } from 'react-native';

const MEMORY_STORE: Record<string, string> = {};

async function getNativeFileUri(key: string): Promise<string | null> {
  try {
    const fs = require('expo-file-system');
    if (!fs.documentDirectory) return null;
    const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${fs.documentDirectory}sefernet_${safeKey}.txt`;
  } catch {
    return null;
  }
}

export async function getStoredItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  const uri = await getNativeFileUri(key);
  if (uri) {
    try {
      const fs = require('expo-file-system');
      const info = await fs.getInfoAsync(uri);
      if (info.exists) {
        return await fs.readAsStringAsync(uri);
      }
    } catch {
      // fall back to in-memory
    }
  }
  return MEMORY_STORE[key] ?? null;
}

export async function setStoredItem(key: string, value: string): Promise<void> {
  MEMORY_STORE[key] = value;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
    return;
  }
  const uri = await getNativeFileUri(key);
  if (uri) {
    try {
      const fs = require('expo-file-system');
      await fs.writeAsStringAsync(uri, value);
    } catch {
      // ignore native FS error
    }
  }
}

export async function removeStoredItem(key: string): Promise<void> {
  delete MEMORY_STORE[key];
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(key);
    return;
  }
  const uri = await getNativeFileUri(key);
  if (uri) {
    try {
      const fs = require('expo-file-system');
      const info = await fs.getInfoAsync(uri);
      if (info.exists) {
        await fs.deleteAsync(uri);
      }
    } catch {
      // ignore
    }
  }
}
