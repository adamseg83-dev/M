import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { clearPreviousAppFromBrowserOnce } from './utils/browserCleanup';

async function bootstrapApp(): Promise<void> {
  await clearPreviousAppFromBrowserOnce();

  if ('serviceWorker' in navigator) {
    if (import.meta.env?.DEV) {
      // Ensure stale dev service workers never cause reload loops or cached Vite modules
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister()))
        .catch(() => {});
    } else if (window.location.protocol === 'https:' || window.location.protocol === 'http:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  const rootEl = document.getElementById('root');
  if (rootEl) {
    createRoot(rootEl).render(<App />);
  }
}

void bootstrapApp();
