import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PALETTE, StickyNote } from '../ui/StickyNote';
import type { NoteData } from '../ui/StickyNote';
import '../ui/notes.css';
import './onboarding.css';

const isMac = /Mac|iPhone|iPad/i.test(navigator.platform);

const dvar = (ms: number) => ({ '--d': `${ms}ms` } as React.CSSProperties);

function Onboarding() {
  const [held, setHeld] = useState({ alt: false, mod: false, n: false });
  const [notes, setNotes] = useState<NoteData[]>([]);
  const spawnCount = useRef(0);
  const nRelease = useRef<number | undefined>(undefined);

  const spawn = () => {
    const i = spawnCount.current++;
    const id = `demo-${i}`;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const x = 40 + Math.random() * Math.max(160, w - 300);
    const y = 40 + Math.random() * Math.max(160, h - 320);
    // start on the default yellow, then wander through the palette
    const color = PALETTE[(2 + i) % PALETTE.length];
    setNotes((prev) => [
      ...prev,
      { id, x, y, color, text: '', html: '', size: 'm' as const, z: prev.length + 1, createdAt: Date.now() },
    ]);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const mod = e.ctrlKey;
      const isN = e.code === 'KeyN';
      setHeld((prev) => ({ alt: e.altKey, mod, n: isN || prev.n }));
      if (isN) {
        // macOS swallows keyup while ⌘ is held — auto-release the keycap
        window.clearTimeout(nRelease.current);
        nRelease.current = window.setTimeout(
          () => setHeld((p) => ({ ...p, n: false })),
          500,
        );
        if (e.altKey && mod) {
          e.preventDefault();
          spawn();
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      const mod = e.ctrlKey;
      setHeld((prev) => ({ alt: e.altKey, mod, n: e.code === 'KeyN' ? false : prev.n }));
    };
    const clear = () => setHeld({ alt: false, mod: false, n: false });
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      window.clearTimeout(nRelease.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patch = (id: string, p: Partial<NoteData>) =>
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...p } : n)));
  const remove = (id: string) => setNotes((prev) => prev.filter((n) => n.id !== id));
  const front = (id: string) =>
    setNotes((prev) => {
      const top = prev.reduce((m, n) => Math.max(m, n.z), 0);
      const me = prev.find((n) => n.id === id);
      return !me || me.z === top ? prev : prev.map((n) => (n.id === id ? { ...n, z: top + 1 } : n));
    });

  const keys = isMac
    ? [
        { sym: '⌃', lbl: 'control', on: held.mod, corner: true },
        { sym: '⌥', lbl: 'option', on: held.alt, corner: true },
        { sym: 'N', lbl: null, on: held.n },
      ]
    : [
        { sym: 'Ctrl', lbl: 'control', on: held.mod, small: true },
        { sym: 'Alt', lbl: 'alt', on: held.alt, small: true },
        { sym: 'N', lbl: null, on: held.n },
      ];

  return (
    <main className="ob-main">
      <section className="ob-hero">
        <img className="ob-logo ob-reveal" style={dvar(0)} src="Logo.svg" alt="mochi" />
        <h1 className="ob-reveal" style={dvar(60)}>Sticky notes, anywhere on the web</h1>
        <p className="ob-sub ob-reveal" style={dvar(120)}>
          No account, no cloud — notes are saved on this device, per site.
        </p>
        <div className="ob-keys ob-reveal" style={dvar(200)}>
          {keys.map((k, i) => (
            <span key={k.sym} style={{ display: 'contents' }}>
              {i > 0 && <span className="ob-plus" aria-hidden="true">+</span>}
              <div className={`ob-key${'corner' in k && k.corner ? ' ob-key-corner' : ''}`} data-pressed={k.on}>
                <span className={`sym${'small' in k && k.small ? ' sym-sm' : ''}`}>{k.sym}</span>
                {k.lbl && <span className="lbl">{k.lbl}</span>}
              </div>
            </span>
          ))}
        </div>
        <p className="ob-hint ob-reveal" style={dvar(280)} aria-live="polite">
          {notes.length === 0
            ? 'Press the shortcut to drop a note right where your cursor is. Go ahead — try it now.'
            : 'There it is. Drag it around — click into it to type and style.'}
        </p>
      </section>
      <div className="sn-layer">
        {notes.map((n) => (
          <StickyNote
            key={n.id}
            note={n}
            entrance="pop"
            onPatch={(p) => patch(n.id, p)}
            onDelete={() => remove(n.id)}
            onFront={() => front(n.id)}
          />
        ))}
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Onboarding />);
