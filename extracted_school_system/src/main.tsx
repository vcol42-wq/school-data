import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Electron on Windows has a known Chromium bug where native window.alert()
// permanently breaks keyboard focus for <input> fields until the app restarts.
// Replace window.alert globally with a non-blocking RTL toast notification.
if (typeof window !== 'undefined') {
  const showNonBlockingToast = (rawMessage: unknown) => {
    const message = String(rawMessage ?? '').trim();
    if (!message || typeof document === 'undefined' || !document.body) return;

    let container = document.getElementById('principal-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'principal-toast-container';
      container.setAttribute('dir', 'rtl');
      container.style.cssText = [
        'position:fixed',
        'top:20px',
        'left:50%',
        'transform:translateX(-50%)',
        'z-index:2147483647',
        'display:flex',
        'flex-direction:column',
        'gap:10px',
        'max-width:min(540px, 92vw)',
        'width:max-content',
        'pointer-events:none',
      ].join(';');
      document.body.appendChild(container);
    }

    const isError = message.includes('⚠️') || message.includes('خطأ') || message.includes('فشل') || message.includes('مكرر');
    const toast = document.createElement('div');
    toast.style.cssText = [
      'pointer-events:auto',
      'display:flex',
      'align-items:flex-start',
      'justify-content:space-between',
      'gap:12px',
      'padding:14px 18px',
      'border-radius:16px',
      'font-family:Tajawal, Cairo, sans-serif',
      'font-size:13px',
      'font-weight:800',
      'line-height:1.6',
      'white-space:pre-line',
      'box-shadow:0 18px 40px -10px rgba(15,23,42,0.35)',
      'border:2px solid ' + (isError ? '#f43f5e' : '#10b981'),
      'background:' + (isError ? '#fff1f2' : '#ecfdf5'),
      'color:' + (isError ? '#881337' : '#064e3b'),
      'transition:opacity 0.25s ease, transform 0.25s ease',
    ].join(';');

    const textEl = document.createElement('div');
    textEl.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = [
      'border:none',
      'background:transparent',
      'color:inherit',
      'font-weight:900',
      'font-size:14px',
      'cursor:pointer',
      'padding:0 4px',
      'opacity:0.7',
    ].join(';');

    const removeToast = () => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-8px)';
      window.setTimeout(() => {
        toast.remove();
      }, 250);
    };

    closeBtn.onclick = removeToast;
    toast.appendChild(textEl);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    window.setTimeout(removeToast, isError ? 5500 : 4000);
  };

  window.alert = showNonBlockingToast;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
