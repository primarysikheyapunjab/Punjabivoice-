import { useState } from 'react';
import { Check, Edit2, KeyRound, Plus, Trash2, X } from 'lucide-react';
import type { UiLanguage } from '../types/voice';
import {
  maskApiKey,
  writeApiKeyStore,
  type ApiKeyEntry,
  type ApiKeyStoreState,
} from '../utils/apiKeyManager';

interface ApiKeyManagerModalProps {
  isOpen: boolean;
  lang: UiLanguage;
  store: ApiKeyStoreState;
  onClose: () => void;
  onStoreUpdated: (next: ApiKeyStoreState) => void;
}

export function ApiKeyManagerModal({
  isOpen,
  lang,
  store,
  onClose,
  onStoreUpdated,
}: ApiKeyManagerModalProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newKey, setNewKey] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editKey, setEditKey] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = newKey.trim();
    if (!trimmedKey) {
      setFormError(lang === 'pa' ? 'ਕਿਰਪਾ ਕਰਕੇ Gemini API Key ਦਰਜ ਕਰੋ।' : 'Please enter a Gemini API Key.');
      return;
    }
    const entry: ApiKeyEntry = {
      id: `key-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: newLabel.trim() || `Key ${store.keys.length + 1}`,
      key: trimmedKey,
    };
    const nextKeys = [...store.keys, entry];
    const saved = writeApiKeyStore({
      keys: nextKeys,
      activeIndex: store.keys.length === 0 ? 0 : store.activeIndex,
    });
    onStoreUpdated(saved);
    setNewLabel('');
    setNewKey('');
    setFormError(null);
  };

  const startEdit = (entry: ApiKeyEntry) => {
    setEditingId(entry.id);
    setEditLabel(entry.label);
    setEditKey(entry.key);
    setFormError(null);
  };

  const saveEdit = (id: string) => {
    const trimmedKey = editKey.trim();
    if (!trimmedKey) {
      setFormError(lang === 'pa' ? 'API Key ਖਾਲੀ ਨਹੀਂ ਹੋ ਸਕਦੀ।' : 'API Key cannot be empty.');
      return;
    }
    const nextKeys = store.keys.map((item, idx) =>
      item.id === id
        ? { ...item, label: editLabel.trim() || `Key ${idx + 1}`, key: trimmedKey }
        : item
    );
    const saved = writeApiKeyStore({ keys: nextKeys, activeIndex: store.activeIndex });
    onStoreUpdated(saved);
    setEditingId(null);
    setFormError(null);
  };

  const handleDelete = (id: string) => {
    const nextKeys = store.keys.filter((item) => item.id !== id);
    const nextActive = nextKeys.length === 0 ? 0 : store.activeIndex >= nextKeys.length ? 0 : store.activeIndex;
    const saved = writeApiKeyStore({ keys: nextKeys, activeIndex: nextActive });
    onStoreUpdated(saved);
    if (editingId === id) setEditingId(null);
  };

  const handleSetActive = (index: number) => {
    const saved = writeApiKeyStore({ keys: store.keys, activeIndex: index });
    onStoreUpdated(saved);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'pa' ? 'API Keys ਮੈਨੇਜਰ' : 'API Keys Manager'}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white border border-zinc-200 rounded-2xl max-w-lg w-full max-h-[88vh] flex flex-col shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#C2410C]" />
            <h2 className="text-base font-bold text-zinc-950">
              {lang === 'pa' ? 'ਡਾਇਨਾਮਿਕ API Keys ਰੋਟੇਸ਼ਨ ਮੈਨੇਜਰ' : 'Dynamic API Keys Rotation Manager'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-5">
          <p className="text-xs text-zinc-600 leading-relaxed">
            {lang === 'pa'
              ? 'ਜਿੰਨੀਆਂ ਮਰਜ਼ੀ Gemini API Keys ਜੋੜੋ। ਕੋਟਾ ਪੂਰਾ ਹੋਣ ’ਤੇ ਸਿਸਟਮ ਆਪਣੇ ਆਪ ਅਗਲੀ ਉਪਲਬਧ Key ’ਤੇ ਸਵਿੱਚ ਹੋ ਜਾਵੇਗਾ ਅਤੇ ਆਖਰੀ Key ਤੋਂ ਬਾਅਦ ਵਾਪਸ ਪਹਿਲੀ Key ਨੂੰ ਚੈੱਕ ਕਰੇਗਾ।'
              : 'Add any number of Gemini API Keys. When quota is reached, the system automatically rotates sequentially to the next key and wraps back to Key 1 after the last key.'}
          </p>

          {/* Add New Key Form */}
          <form onSubmit={handleAddKey} className="bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 flex flex-col gap-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder={lang === 'pa' ? 'ਨਾਮ (ਜਿਵੇਂ: Account 1)' : 'Label (e.g. Account 1)'}
                className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
              />
              <input
                type="text"
                value={newKey}
                onChange={(e) => {
                  setNewKey(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="AIzaSy..."
                className="sm:col-span-2 px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
              />
            </div>

            {formError ? <p className="text-xs text-red-600">{formError}</p> : null}

            <button
              type="submit"
              className="self-end inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {lang === 'pa' ? 'ਨਵੀਂ Key ਜੋੜੋ' : 'Add API Key'}
            </button>
          </form>

          {/* Saved Keys List */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-700">
              <span>
                {lang === 'pa'
                  ? `ਸੇਵ ਕੀਤੀਆਂ Keys (${store.keys.length})`
                  : `Saved Keys (${store.keys.length})`}
              </span>
              {store.keys.length > 0 ? (
                <span className="text-[#C2410C]">
                  {lang === 'pa'
                    ? `ਮੌਜੂਦਾ ਐਕਟਿਵ: #${store.activeIndex + 1}`
                    : `Current Active: #${store.activeIndex + 1}`}
                </span>
              ) : null}
            </div>

            {store.keys.length === 0 ? (
              <div className="p-4 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 rounded-xl">
                {lang === 'pa'
                  ? 'ਅਜੇ ਕੋਈ ਨਿੱਜੀ Key ਨਹੀਂ ਜੋੜੀ ਗਈ (ਸਰਵਰ ਦੀ ਡਿਫੌਲਟ Key ਵਰਤੀ ਜਾ ਰਹੀ ਹੈ)।'
                  : 'No custom keys added yet (using server default key).'}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {store.keys.map((item, idx) => {
                  const isActive = idx === store.activeIndex;
                  const isEditing = editingId === item.id;

                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-[#FFF7ED] border-[#FDBA74]'
                          : 'bg-white border-zinc-200'
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex flex-col gap-2">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={editLabel}
                              onChange={(e) => setEditLabel(e.target.value)}
                              className="px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
                            />
                            <input
                              type="text"
                              value={editKey}
                              onChange={(e) => setEditKey(e.target.value)}
                              className="sm:col-span-2 px-2.5 py-1.5 text-xs font-mono bg-white border border-zinc-300 rounded-lg"
                            />
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 text-xs text-zinc-600 hover:text-zinc-900 cursor-pointer"
                            >
                              {lang === 'pa' ? 'ਰੱਦ ਕਰੋ' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEdit(item.id)}
                              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-zinc-900 rounded-lg cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              {lang === 'pa' ? 'ਸੇਵ ਕਰੋ' : 'Save'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-zinc-900">
                                #{idx + 1} · {item.label}
                              </span>
                              {isActive ? (
                                <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-[#C2410C] text-white rounded-full">
                                  {lang === 'pa' ? 'ਐਕਟਿਵ' : 'Active'}
                                </span>
                              ) : null}
                            </div>
                            <p className="text-xs font-mono text-zinc-500 mt-0.5">
                              {maskApiKey(item.key)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!isActive ? (
                              <button
                                type="button"
                                onClick={() => handleSetActive(idx)}
                                className="px-2.5 py-1 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg cursor-pointer"
                              >
                                {lang === 'pa' ? 'ਚੁਣੋ' : 'Use'}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              title={lang === 'pa' ? 'ਸੋਧ ਕਰੋ' : 'Edit'}
                              className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              title={lang === 'pa' ? 'ਡਿਲੀਟ ਕਰੋ' : 'Delete'}
                              className="p-1.5 text-zinc-500 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
