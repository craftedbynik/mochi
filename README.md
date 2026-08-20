# Mochi

Mochi — sticky notes for the web. Draggable sticky notes on any webpage. Saved locally, per site. No accounts, no sync.

<img width="1280" height="800" alt="mochi1" src="https://github.com/user-attachments/assets/ae6ddc12-1a40-482e-ad1d-aacfe24b0c8e" />

## Build

```
npm install
npm run build
```

## Install in Chrome

1. Open `chrome://extensions`
2. Enable "Developer mode"
3. "Load unpacked" → select the `dist/` folder

## Use

- `⌃ ⌥ N` (Control Option N on macOS) / `Ctrl Alt N` (Windows/Linux) drops a note near your cursor
- Click to type, click away to save
- Drag to move. Notes are pinned to the viewport (they ignore page scroll)
- Floating + button (bottom right, hideable from the popup) drops a note mid-screen
- Clicking into the text opens a floating format bar: color, text size (small/medium/large), bold, strikethrough, bulleted list, delete

## Dev harness

`dist/dev.html` runs the content script against a fake `chrome.storage` shim
(persisted to localStorage) so the note UI can be exercised in a plain browser tab:

```
python3 -m http.server 8123 -d dist
```

## License

Code is [MIT](LICENSE). The Mochi name and logo are **not** licensed for reuse —
forks should ship under their own name and icon.

Privacy: see [PRIVACY.md](PRIVACY.md) — everything stays on your device, no data leaves the browser.
