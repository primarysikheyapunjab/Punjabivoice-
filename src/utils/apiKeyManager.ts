export interface ApiKeyEntry {
  id: string;
  label: string;
  key: string;
}

export interface ApiKeyStoreState {
  keys: ApiKeyEntry[];
  activeIndex: number;
}

const STORAGE_KEY = 'bolivoice_gemini_api_keys_v1';
const CHANGE_EVENT = 'bolivoice-api-keys-changed';

export function readApiKeyStore(): ApiKeyStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { keys: [], activeIndex: 0 };
    const parsed = JSON.parse(raw) as Partial<ApiKeyStoreState>;
    const validKeys = Array.isArray(parsed.keys)
      ? parsed.keys.filter(
          (item): item is ApiKeyEntry =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.key === 'string' &&
            item.key.trim().length > 0
        )
      : [];
    const rawIndex = typeof parsed.activeIndex === 'number' ? Math.floor(parsed.activeIndex) : 0;
    const activeIndex =
      validKeys.length === 0 ? 0 : ((rawIndex % validKeys.length) + validKeys.length) % validKeys.length;
    return { keys: validKeys, activeIndex };
  } catch {
    return { keys: [], activeIndex: 0 };
  }
}

export function writeApiKeyStore(nextState: ApiKeyStoreState): ApiKeyStoreState {
  const validKeys = nextState.keys.filter((k) => k.key.trim().length > 0);
  const activeIndex =
    validKeys.length === 0
      ? 0
      : ((Math.floor(nextState.activeIndex) % validKeys.length) + validKeys.length) % validKeys.length;
  const normalized: ApiKeyStoreState = { keys: validKeys, activeIndex };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: normalized }));
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

export function subscribeApiKeyStore(listener: (state: ApiKeyStoreState) => void): () => void {
  const onCustom = (e: Event) => {
    const custom = e as CustomEvent<ApiKeyStoreState>;
    listener(custom.detail ?? readApiKeyStore());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener(readApiKeyStore());
  };
  window.addEventListener(CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function getApiKeyHeaders(): Record<string, string> {
  const { keys, activeIndex } = readApiKeyStore();
  if (keys.length === 0) return {};
  return {
    'x-gemini-api-keys': JSON.stringify(keys.map((k) => k.key.trim())),
    'x-gemini-active-index': String(activeIndex),
  };
}

export function syncActiveKeyIndexFromResponse(res: Response): void {
  const headerVal = res.headers.get('X-Gemini-Active-Index');
  if (headerVal === null) return;
  const nextIdx = Number(headerVal);
  if (!Number.isFinite(nextIdx) || nextIdx < 0) return;
  const current = readApiKeyStore();
  if (current.keys.length === 0) return;
  const safeIdx = Math.floor(nextIdx) % current.keys.length;
  if (safeIdx !== current.activeIndex) {
    writeApiKeyStore({ keys: current.keys, activeIndex: safeIdx });
  }
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}
