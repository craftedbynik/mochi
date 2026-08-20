import { createRoot } from 'react-dom/client';
import App from './App';
import notesCss from '../ui/notes.css';

const HOST_ID = '__sticky_notes_host__';

if (window.top === window && !document.getElementById(HOST_ID)) {
  const host = document.createElement('div');
  host.id = HOST_ID;
  // width/height 0 so the host never affects layout; notes overflow it
  host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = notesCss;
  shadow.append(style);
  const mount = document.createElement('div');
  shadow.append(mount);
  document.documentElement.append(host);
  createRoot(mount).render(<App />);
}
