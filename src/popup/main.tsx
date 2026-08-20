import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './popup.css';

const isMac = /Mac|iPhone|iPad/i.test(navigator.platform);
const VERSION =
  typeof chrome !== 'undefined' && chrome.runtime?.getManifest
    ? chrome.runtime.getManifest().version
    : '0.1.0';

function Popup() {
  const [host, setHost] = useState<string | null>(null);
  const [tabId, setTabId] = useState<number | null>(null);
  const [fab, setFab] = useState(true);
  const [count, setCount] = useState(0);
  const [held, setHeld] = useState({ ctrl: false, alt: false, n: false });
  const nRelease = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
      setHost('');
      return;
    }
    void (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const url = tab?.url ?? '';
        if (!/^https?:/.test(url)) {
          setHost('');
          return;
        }
        const h = new URL(url).hostname.replace(/^www\./, '');
        setHost(h);
        setTabId(tab?.id ?? null);
        const got = await chrome.storage.local.get(['settings', `notes::${h}`]);
        setFab((got.settings as { button?: boolean } | undefined)?.button !== false);
        const list = got[`notes::${h}`];
        setCount(Array.isArray(list) ? list.length : 0);
      } catch {
        setHost('');
      }
    })();
  }, []);

  // keycaps react to the real keys, same as onboarding
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const isN = e.code === 'KeyN';
      setHeld((p) => ({ ctrl: e.ctrlKey, alt: e.altKey, n: isN || p.n }));
      if (isN) {
        window.clearTimeout(nRelease.current);
        nRelease.current = window.setTimeout(() => setHeld((p) => ({ ...p, n: false })), 500);
      }
    };
    const up = (e: KeyboardEvent) =>
      setHeld((p) => ({ ctrl: e.ctrlKey, alt: e.altKey, n: e.code === 'KeyN' ? false : p.n }));
    const clear = () => setHeld({ ctrl: false, alt: false, n: false });
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      window.clearTimeout(nRelease.current);
    };
  }, []);

  const toggle = async () => {
    const next = !fab;
    setFab(next);
    try {
      await chrome.storage.local.set({ settings: { button: next } });
    } catch {
      /* not in an extension context */
    }
  };

  const keys = isMac
    ? [
        { cap: '⌃', on: held.ctrl },
        { cap: '⌥', on: held.alt },
        { cap: 'N', on: held.n },
      ]
    : [
        { cap: 'Ctrl', on: held.ctrl },
        { cap: 'Alt', on: held.alt },
        { cap: 'N', on: held.n },
      ];

  return (
    <div className="pp">
      <img className="pp-logo" src="Logo.svg" alt="mochi" />
      <div className="pp-keys">
        {keys.map((k) => (
          <span key={k.cap} className="pp-kbd" data-on={k.on}>
            {k.cap}
          </span>
        ))}
        <span className="pp-hint">drops a note</span>
      </div>
      {host === null ? (
        <div className="pp-empty" aria-hidden="true" />
      ) : host ? (
        <div className="pp-card">
          <div>
            <div className="pp-title">Floating + button</div>
            <div className="pp-sub">
              On every site · {count === 0 ? 'no notes yet' : count === 1 ? '1 note' : `${count} notes`} on {host}
            </div>
          </div>
          <button
            type="button"
            className="pp-switch"
            role="switch"
            aria-checked={fab}
            aria-label="Show floating button"
            onClick={toggle}
          />
        </div>
      ) : (
        <p className="pp-empty">Open a website to start dropping notes.</p>
      )}
      <div className="pp-foot">
        <span>v{VERSION}</span>
        <span>Nik Loginov</span>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Popup />);
