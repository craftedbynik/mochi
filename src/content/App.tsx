import { useCallback, useEffect, useRef, useState } from 'react';
import { PALETTE, StickyNote, TrashIcon } from '../ui/StickyNote';
import type { NoteData } from '../ui/StickyNote';
import { pageKey } from './pageKey';
import { loadNotes, saveNotes, subscribe } from './storage';

const newId = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function App() {
  const [key, setKey] = useState(() => pageKey());
  const [notes, setNotes] = useState<NoteData[] | null>(null);
  const [showFab, setShowFab] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastSpawned, setLastSpawned] = useState<string | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const notesRef = useRef<NoteData[] | null>(null);
  notesRef.current = notes;
  const keyRef = useRef(key);
  keyRef.current = key;
  const spawnedIds = useRef(new Set<string>());
  const initialIds = useRef(new Set<string>());
  const lastColor = useRef<string>('');
  const mouse = useRef({ x: window.innerWidth / 2, y: window.innerHeight / 3 });

  // SPA route changes: pushState/replaceState re-broadcast by history-patch.js,
  // plus native popstate/hashchange.
  useEffect(() => {
    const onNav = () => {
      const k = pageKey();
      setKey((prev) => (prev === k ? prev : k));
    };
    window.addEventListener('sticky-notes:navigation', onNav);
    window.addEventListener('popstate', onNav);
    window.addEventListener('hashchange', onNav);
    return () => {
      window.removeEventListener('sticky-notes:navigation', onNav);
      window.removeEventListener('popstate', onNav);
      window.removeEventListener('hashchange', onNav);
    };
  }, []);

  // Load this site's notes; stay in sync with other tabs on the same site.
  useEffect(() => {
    let alive = true;
    setNotes(null);
    setLastSpawned(null);
    spawnedIds.current.clear();
    void loadNotes(key).then((loaded) => {
      if (!alive) return;
      initialIds.current = new Set(loaded.map((n) => n.id));
      setNotes(loaded);
    });
    const off = subscribe(key, (next) => {
      if (JSON.stringify(next) !== JSON.stringify(notesRef.current)) setNotes(next);
    });
    return () => {
      alive = false;
      off();
    };
  }, [key]);

  // Global setting: show/hide the floating + button.
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const got = await chrome.storage.local.get('settings');
        if (alive) setShowFab((got.settings as { button?: boolean } | undefined)?.button !== false);
      } catch {
        /* keep default */
      }
    })();
    const listener = (
      changes: { [k: string]: chrome.storage.StorageChange },
      area: string,
    ) => {
      if (area === 'local' && changes.settings) {
        setShowFab((changes.settings.newValue as { button?: boolean } | undefined)?.button !== false);
      }
    };
    try {
      chrome.storage.onChanged.addListener(listener);
    } catch {
      /* shim without onChanged */
    }
    return () => {
      alive = false;
      try {
        chrome.storage.onChanged.removeListener(listener);
      } catch {
        /* ignore */
      }
    };
  }, []);

  const commit = useCallback((updater: (prev: NoteData[]) => NoteData[]) => {
    setNotes((prev) => {
      const next = updater(prev ?? []);
      void saveNotes(keyRef.current, next);
      return next;
    });
  }, []);

  // All coordinates are viewport-frame; the host layer is position:fixed.
  const spawn = useCallback(
    (clientX: number, clientY: number) => {
      // an empty note already on the page? focus it instead of stacking blanks
      const empty = (notesRef.current ?? []).find((n) => !n.text.trim());
      if (empty) {
        setLastSpawned(empty.id);
        setFocusNonce((v) => v + 1);
        return;
      }
      const id = newId();
      spawnedIds.current.add(id);
      const x = Math.max(2, clientX - 22);
      const y = Math.max(2, clientY - 18);
      const choices = PALETTE.filter((c) => c !== lastColor.current);
      const color = choices[Math.floor(Math.random() * choices.length)];
      lastColor.current = color;
      commit((prev) => {
        const z = prev.reduce((m, n) => Math.max(m, n.z), 0) + 1;
        return [...prev, { id, x, y, color, text: '', html: '', size: 'm' as const, z, createdAt: Date.now() }];
      });
      setLastSpawned(id);
    },
    [commit],
  );

  const spawnCenter = useCallback(() => {
    spawn(window.innerWidth / 2 - 78, window.innerHeight / 2 - 82);
  }, [spawn]);

  // Hotkey (Ctrl+Alt+N / ⌃⌥N) drops a note near the cursor.
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && !e.metaKey && !e.shiftKey && e.code === 'KeyN') {
        e.preventDefault();
        spawn(mouse.current.x, mouse.current.y);
      }
    };
    const onDevSpawn = (e: Event) => {
      const d = (e as CustomEvent).detail ?? {};
      spawn(d.x ?? mouse.current.x, d.y ?? mouse.current.y);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('keydown', onKey, true);
    const dev = Boolean((window as { __STICKY_DEV__?: boolean }).__STICKY_DEV__);
    if (dev) window.addEventListener('sticky-dev:spawn', onDevSpawn);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('keydown', onKey, true);
      if (dev) window.removeEventListener('sticky-dev:spawn', onDevSpawn);
    };
  }, [spawn]);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [confirmOpen]);

  const deleteAll = useCallback(() => {
    commit(() => []);
    setConfirmOpen(false);
  }, [commit]);

  const patch = useCallback(
    (id: string, p: Partial<NoteData>) => {
      commit((prev) => prev.map((n) => (n.id === id ? { ...n, ...p } : n)));
    },
    [commit],
  );

  const remove = useCallback(
    (id: string) => {
      commit((prev) => prev.filter((n) => n.id !== id));
    },
    [commit],
  );

  const front = useCallback(
    (id: string) => {
      const current = notesRef.current ?? [];
      const top = current.reduce((m, n) => Math.max(m, n.z), 0);
      const me = current.find((n) => n.id === id);
      if (!me || me.z === top) return;
      commit((prev) => prev.map((n) => (n.id === id ? { ...n, z: top + 1 } : n)));
    },
    [commit],
  );

  if (notes === null) return null;

  return (
    <div className="sn-layer">
      {notes.map((n, i) => (
        <StickyNote
          key={n.id}
          note={n}
          anchor="fixed"
          focusNonce={focusNonce}
          entrance={spawnedIds.current.has(n.id) ? 'pop' : 'fade'}
          enterDelay={initialIds.current.has(n.id) ? Math.min(i * 30, 240) : 0}
          autoFocus={n.id === lastSpawned}
          onPatch={(p) => patch(n.id, p)}
          onDelete={() => remove(n.id)}
          onFront={() => front(n.id)}
        />
      ))}
      {showFab && notes.length > 0 && (
        <button
          type="button"
          className="sn-fab-secondary"
          aria-label="Delete all notes on this site"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setConfirmOpen(true)}
        >
          <TrashIcon size={18} weight={1.7} />
        </button>
      )}
      {confirmOpen && (
        <div
          className="sn-modal-overlay"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="sn-modal"
            role="alertdialog"
            aria-modal="true"
            aria-label="Delete all notes on this site"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sn-modal-title">Delete all notes on this site?</div>
            <div className="sn-modal-sub">
              {notes.length === 1 ? 'The note' : `All ${notes.length} notes`} on {key} will be
              gone for good.
            </div>
            <div className="sn-modal-actions">
              <button type="button" className="sn-btn sn-btn-secondary" autoFocus onClick={() => setConfirmOpen(false)}>
                Cancel
              </button>
              <button type="button" className="sn-btn sn-btn-danger" onClick={deleteAll}>
                Delete all
              </button>
            </div>
          </div>
        </div>
      )}
      {showFab && (
        <button
          type="button"
          className="sn-fab"
          aria-label="New sticky note"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            const el = e.currentTarget;
            el.classList.remove('sn-fab-bounce');
            void el.offsetWidth; // restart the animation on rapid clicks
            el.classList.add('sn-fab-bounce');
            spawnCenter();
          }}
          onAnimationEnd={(e) => {
            if (e.animationName === 'sn-fab-pop') e.currentTarget.classList.remove('sn-fab-bounce');
          }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M9 3v12M3 9h12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  );
}
