import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export const PALETTE = ['#FD75C7', '#F23F3A', '#FFB500', '#00BD59', '#01A0FC', '#B458F6'] as const;
export const DEFAULT_COLOR = '#FFB500';

const COLOR_NAMES: Record<string, string> = {
  '#FD75C7': 'Pink',
  '#F23F3A': 'Red',
  '#FFB500': 'Yellow',
  '#00BD59': 'Green',
  '#01A0FC': 'Blue',
  '#B458F6': 'Purple',
};

export type NoteSize = 's' | 'm' | 'l';
export type NoteAlign = 'left' | 'center' | 'right';
const ALIGNS: NoteAlign[] = ['left', 'center', 'right'];
const SIZES: NoteSize[] = ['s', 'm', 'l'];
const SIZE_LABELS: Record<NoteSize, string> = { s: 'Small', m: 'Medium', l: 'Large' };

export type NoteData = {
  id: string;
  x: number;
  y: number;
  color: string;
  text: string;   // plain-text mirror of the content
  html?: string;  // rich content (bold / strikethrough / lists)
  size?: NoteSize;
  align?: NoteAlign;
  z: number;
  createdAt: number;
};

// Formatting produces a tiny fixed vocabulary of tags; strip everything else
// (and every attribute) on the way in and out of storage.
const ALLOWED_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'S', 'STRIKE', 'DEL', 'UL', 'OL', 'LI', 'BR', 'DIV', 'P', 'SPAN']);

export function sanitizeHtml(html: string): string {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const walk = (node: Element | DocumentFragment) => {
    for (const el of [...node.children]) {
      walk(el);
      if (!ALLOWED_TAGS.has(el.tagName)) {
        el.replaceWith(...el.childNodes);
      } else {
        for (const attr of [...el.attributes]) el.removeAttribute(attr.name);
      }
    }
  };
  walk(tpl.content);
  return tpl.innerHTML;
}

const escapeHtml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

// Notes saved before rich text existed only have .text
const noteHtml = (n: NoteData) => sanitizeHtml(n.html ?? escapeHtml(n.text ?? ''));

type Props = {
  note: NoteData;
  /* 'fixed' notes live in viewport coords, 'page' notes in document coords */
  anchor?: 'fixed' | 'page';
  entrance: 'pop' | 'fade';
  enterDelay?: number;
  autoFocus?: boolean;
  /* bump to re-focus an already-mounted autoFocus note (empty-note reuse) */
  focusNonce?: number;
  onPatch: (patch: Partial<NoteData>) => void;
  onDelete: () => void;
  onFront: () => void;
};

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  offX: number;
  offY: number;
  active: boolean;
  v: number;
  lastX: number;
  lastT: number;
};

const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function TbButton({
  label,
  active,
  wide,
  edge,
  danger,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  wide?: boolean;
  edge?: 'left' | 'right';
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  // The toolbar cancels pointerdown to keep focus in the note, which also
  // suppresses :active — track pressed state by hand for the press feedback.
  const [down, setDown] = useState(false);
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`sn-tb-btn${active ? ' is-active' : ''}${down ? ' is-down' : ''}${wide ? ' is-wide' : ''}${edge ? ` is-edge-${edge}` : ''}${danger ? ' is-danger' : ''}`}
      aria-label={label}
      aria-pressed={active}
      onPointerDown={() => setDown(true)}
      onPointerUp={() => setDown(false)}
      onPointerLeave={() => setDown(false)}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const Chevron = () => (
  <svg className="sn-tb-chev" width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
    <path d="M1.5 2.75L4 5.25l2.5-2.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const BoldIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <text x="8" y="12" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="currentColor">B</text>
  </svg>
);

const StrikeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <text x="8" y="12" textAnchor="middle" fontSize="12" fontWeight="500" fill="currentColor">S</text>
    <path d="M2.5 8h11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

const ListIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="3" cy="4" r="1.1" fill="currentColor" />
    <circle cx="3" cy="8" r="1.1" fill="currentColor" />
    <circle cx="3" cy="12" r="1.1" fill="currentColor" />
    <path d="M6.5 4H13M6.5 8H13M6.5 12H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const ALIGN_PATHS: Record<NoteAlign, string> = {
  left: 'M2.5 4h11M2.5 8h7M2.5 12h9.5',
  center: 'M2.5 4h11M4.5 8h7M3.5 12h9',
  right: 'M2.5 4h11M6.5 8h7M4 12h9.5',
};

const AlignIcon = ({ align }: { align: NoteAlign }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d={ALIGN_PATHS[align]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const TrashIcon = ({ size = 16, weight = 1.3 }: { size?: number; weight?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.8 4.4h10.4M5.5 4.4V3.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.2M4.3 4.4l.55 8.2a1.2 1.2 0 0 0 1.2 1.12h3.9a1.2 1.2 0 0 0 1.2-1.12l.55-8.2" />
  </svg>
);

const CheckIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2.5 6.5l2.4 2.4L9.5 3.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function StickyNote({ note, anchor = 'page', entrance, enterDelay = 0, autoFocus, focusNonce = 0, onPatch, onDelete, onFront }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const phys = useRef({ t: 0, v: 0, target: 0, lift: 1, raf: 0, lastTime: 0 });
  const saveTimer = useRef<number | undefined>(undefined);
  const prevUserSelect = useRef('');
  const [leaving, setLeaving] = useState(false);
  const [entered, setEntered] = useState(false);
  const [editing, setEditing] = useState(false);
  const [below, setBelow] = useState(false);
  const [popover, setPopover] = useState<null | 'color' | 'size' | 'align'>(null);
  const [fmt, setFmt] = useState({ bold: false, strike: false, list: false });

  const size: NoteSize = note.size ?? 'm';
  const align: NoteAlign = note.align ?? 'left';

  // Content is uncontrolled while editing; pull external updates in when not focused.
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const root = el.getRootNode() as Document | ShadowRoot;
    const next = noteHtml(note);
    if (root.activeElement !== el && el.innerHTML !== next) el.innerHTML = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.html, note.text]);

  useEffect(() => {
    if (autoFocus) textRef.current?.focus({ preventScroll: true });
  }, [autoFocus, focusNonce]);

  useEffect(() => {
    const p = phys.current;
    return () => {
      window.clearTimeout(saveTimer.current);
      cancelAnimationFrame(p.raf);
    };
  }, []);

  const collect = () => {
    const el = textRef.current;
    if (!el) return null;
    return { html: sanitizeHtml(el.innerHTML), text: el.innerText.replace(/\n$/, '') };
  };

  const flushText = () => {
    window.clearTimeout(saveTimer.current);
    const c = collect();
    if (c && (c.html !== (note.html ?? '') || c.text !== note.text)) onPatch(c);
  };

  const scheduleSave = () => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      const c = collect();
      if (c) onPatch(c);
    }, 400);
  };

  const refreshFmt = () => {
    try {
      setFmt({
        bold: document.queryCommandState('bold'),
        strike: document.queryCommandState('strikeThrough'),
        list: document.queryCommandState('insertUnorderedList'),
      });
    } catch {
      /* selection not queryable */
    }
  };

  useEffect(() => {
    if (!editing) return;
    document.addEventListener('selectionchange', refreshFmt);
    return () => document.removeEventListener('selectionchange', refreshFmt);
  }, [editing]);

  const exec = (cmd: string) => {
    textRef.current?.focus();
    document.execCommand(cmd);
    refreshFmt();
    scheduleSave();
  };

  const onTextFocus = () => {
    setEditing(true);
    const r = rootRef.current?.getBoundingClientRect();
    setBelow(!!r && r.top < 96); // no room above → toolbar flips under the note
    refreshFmt();
  };

  useLayoutEffect(() => {
    if (!editing) return;
    const tb = toolbarRef.current;
    if (!tb) return;
    tb.style.setProperty('--tb-shift', '0px');
    const tr = tb.getBoundingClientRect();
    const margin = 8;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    let shift = 0;
    if (tr.left < margin) shift = margin - tr.left;
    else if (tr.right > vw - margin) shift = vw - margin - tr.right;
    if (shift) tb.style.setProperty('--tb-shift', `${Math.round(shift)}px`);
  }, [editing, below]);

  const onTextBlur = () => {
    setEditing(false);
    setPopover(null);
    flushText();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || drag.current || leaving) return;
    const target = e.target as HTMLElement;
    onFront();
    const el = rootRef.current!;
    const root = el.getRootNode() as Document | ShadowRoot;
    // if the note is being edited, a press on the text is a selection, not a drag
    if (root.activeElement === textRef.current && target.closest('.sn-text')) return;
    const px = anchor === 'fixed' ? e.clientX : e.pageX;
    const py = anchor === 'fixed' ? e.clientY : e.pageY;
    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offX: px - note.x,
      offY: py - note.y,
      active: false,
      v: 0,
      lastX: px,
      lastT: e.timeStamp,
    };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone (or synthetic) — drag still works via bubbling */
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const el = rootRef.current!;
    const card = cardRef.current!;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 4) return;
      d.active = true;
      const root = el.getRootNode() as Document | ShadowRoot;
      if (root.activeElement === textRef.current) textRef.current?.blur();
      card.style.transformOrigin = `${d.offX}px ${d.offY}px`;
      el.classList.add('sn-dragging');
      prevUserSelect.current = document.documentElement.style.userSelect;
      document.documentElement.style.userSelect = 'none';
      if (!reducedMotion()) {
        // slightly underdamped spring chasing the velocity-derived target tilt:
        // direction changes swing through zero instead of snapping
        const p = phys.current;
        p.t = 0;
        p.v = 0;
        p.target = 0;
        p.lift = 1;
        p.lastTime = performance.now();
        const OMEGA = 18;
        const ZETA = 0.85;
        const step = (now: number) => {
          const dt = Math.min(0.05, (now - p.lastTime) / 1000);
          p.lastTime = now;
          const accel = OMEGA * OMEGA * (p.target - p.t) - 2 * ZETA * OMEGA * p.v;
          p.v += accel * dt;
          p.t += p.v * dt;
          p.lift += (1.035 - p.lift) * Math.min(1, dt * 12);
          card.style.setProperty('--tilt', `${p.t.toFixed(2)}deg`);
          card.style.setProperty('--lift', p.lift.toFixed(4));
          p.raf = requestAnimationFrame(step);
        };
        p.raf = requestAnimationFrame(step);
      }
    }
    const px = anchor === 'fixed' ? e.clientX : e.pageX;
    const py = anchor === 'fixed' ? e.clientY : e.pageY;
    el.style.left = `${Math.max(2, px - d.offX)}px`;
    el.style.top = `${Math.max(2, py - d.offY)}px`;
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) {
      const instant = ((px - d.lastX) / dt) * 1000; // px/s
      d.v = d.v * 0.6 + instant * 0.4;
      d.lastX = px;
      d.lastT = e.timeStamp;
      phys.current.target = 8 * Math.tanh(d.v / 350);
    }
  };

  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    drag.current = null;
    if (!d.active) return;
    const el = rootRef.current!;
    cancelAnimationFrame(phys.current.raf);
    el.classList.remove('sn-dragging');
    const card = cardRef.current!;
    card.style.setProperty('--tilt', '0deg');
    card.style.removeProperty('--lift');
    document.documentElement.style.userSelect = prevUserSelect.current;
    onPatch({
      x: parseFloat(el.style.left) || note.x,
      y: parseFloat(el.style.top) || note.y,
    });
  };

  const requestDelete = () => {
    window.clearTimeout(saveTimer.current);
    setLeaving(true);
  };

  const onCardAnimationEnd = () => {
    if (leaving) onDelete();
    else setEntered(true); // release the entrance animation so transform (tilt/lift) works
  };

  return (
    <div
      ref={rootRef}
      className={`sn-note${entered ? '' : ` sn-enter-${entrance}`}${leaving ? ' sn-leaving' : ''}`}
      style={{ left: note.x, top: note.y, zIndex: note.z }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div
        ref={cardRef}
        className="sn-card"
        style={{ '--c': note.color, '--enter-delay': `${enterDelay}ms` } as React.CSSProperties}
        onAnimationEnd={onCardAnimationEnd}
      >
        <div
          ref={textRef}
          className={`sn-text sn-text-${size} sn-align-${align}`}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Sticky note"
          data-placeholder="Write something…"
          onFocus={onTextFocus}
          onBlur={onTextBlur}
          onInput={scheduleSave}
          onPaste={(e) => {
            e.preventDefault();
            const t = e.clipboardData.getData('text/plain');
            if (t) document.execCommand('insertText', false, t);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              if (popover) setPopover(null);
              else (e.target as HTMLElement).blur();
            }
          }}
        />
      </div>

      {editing && !leaving && (
        <div
          ref={toolbarRef}
          className={`sn-toolbar${below ? ' sn-toolbar-below' : ''}`}
          role="toolbar"
          aria-label="Note formatting"
          onPointerDown={(e) => {
            // keep focus (and the toolbar itself) alive while clicking it
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <TbButton
            label="Note color"
            edge="left"
            active={popover === 'color'}
            onClick={() => setPopover((p) => (p === 'color' ? null : 'color'))}
          >
            <span className="sn-tb-swatch" style={{ backgroundColor: note.color }} />
            <Chevron />
          </TbButton>

          <div className="sn-tb-sep" aria-hidden="true" />

          <TbButton
            label="Text size"
            wide
            active={popover === 'size'}
            onClick={() => setPopover((p) => (p === 'size' ? null : 'size'))}
          >
            <span className="sn-tb-sizelabel">{SIZE_LABELS[size]}</span>
            <Chevron />
          </TbButton>

          <div className="sn-tb-sep" aria-hidden="true" />

          <TbButton label="Bold" active={fmt.bold} onClick={() => exec('bold')}>
            <BoldIcon />
          </TbButton>
          <TbButton label="Strikethrough" active={fmt.strike} onClick={() => exec('strikeThrough')}>
            <StrikeIcon />
          </TbButton>
          <TbButton label="Bulleted list" active={fmt.list} onClick={() => exec('insertUnorderedList')}>
            <ListIcon />
          </TbButton>
          <TbButton
            label="Text alignment"
            active={popover === 'align'}
            onClick={() => setPopover((p) => (p === 'align' ? null : 'align'))}
          >
            <AlignIcon align={align} />
          </TbButton>

          <div className="sn-tb-sep" aria-hidden="true" />

          <TbButton label="Delete note" edge="right" danger onClick={requestDelete}>
            <TrashIcon />
          </TbButton>

          {popover === 'color' && (
            <div className="sn-pop sn-pop-colors" role="group" aria-label="Note color">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  tabIndex={-1}
                  className="sn-pop-dot"
                  style={{ backgroundColor: c }}
                  data-active={c === note.color}
                  aria-label={COLOR_NAMES[c]}
                  aria-pressed={c === note.color}
                  onClick={() => {
                    onPatch({ color: c });
                    setPopover(null);
                  }}
                />
              ))}
            </div>
          )}

          {popover === 'align' && (
            <div className="sn-pop sn-pop-align" role="group" aria-label="Text alignment">
              {ALIGNS.map((a) => (
                <TbButton
                  key={a}
                  label={`Align ${a}`}
                  active={a === align}
                  onClick={() => {
                    onPatch({ align: a });
                    setPopover(null);
                  }}
                >
                  <AlignIcon align={a} />
                </TbButton>
              ))}
            </div>
          )}

          {popover === 'size' && (
            <div className="sn-pop sn-pop-size" role="menu" aria-label="Text size">
              {SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  tabIndex={-1}
                  role="menuitemradio"
                  aria-checked={s === size}
                  className="sn-pop-item"
                  onClick={() => {
                    onPatch({ size: s });
                    setPopover(null);
                  }}
                >
                  <span>{SIZE_LABELS[s]}</span>
                  {s === size && <CheckIcon />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
