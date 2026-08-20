import type { NoteData } from '../ui/StickyNote';

const PREFIX = 'notes::';

export async function loadNotes(key: string): Promise<NoteData[]> {
  const sk = PREFIX + key;
  try {
    const all = await chrome.storage.local.get(null);
    let list = Array.isArray(all[sk]) ? (all[sk] as NoteData[]) : [];
    // one-time migration: fold old per-URL keys (notes::https://host/path)
    // for this site into the per-site key
    const legacy = Object.keys(all).filter((k) => {
      if (!k.startsWith(PREFIX + 'http')) return false;
      try {
        return new URL(k.slice(PREFIX.length)).hostname.replace(/^www\./, '') === key;
      } catch {
        return false;
      }
    });
    if (legacy.length) {
      const merged = [...list];
      for (const k of legacy) if (Array.isArray(all[k])) merged.push(...(all[k] as NoteData[]));
      const seen = new Set<string>();
      list = merged.filter((n) => !seen.has(n.id) && Boolean(seen.add(n.id)));
      if (list.length) await chrome.storage.local.set({ [sk]: list });
      await chrome.storage.local.remove(legacy);
    }
    return list.map((n) => ({ size: 'm' as const, ...n }));
  } catch {
    return [];
  }
}

export async function saveNotes(key: string, notes: NoteData[]): Promise<void> {
  const sk = PREFIX + key;
  try {
    if (notes.length) await chrome.storage.local.set({ [sk]: notes });
    else await chrome.storage.local.remove(sk);
  } catch {
    // extension reloaded / context invalidated — nothing to do
  }
}

export function subscribe(key: string, onChange: (notes: NoteData[]) => void): () => void {
  const sk = PREFIX + key;
  const listener = (
    changes: { [k: string]: chrome.storage.StorageChange },
    area: string,
  ) => {
    if (area === 'local' && changes[sk]) onChange((changes[sk].newValue as NoteData[]) ?? []);
  };
  try {
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  } catch {
    return () => {};
  }
}
