import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Register Progressive Web App service worker using relative path (works on GitHub Pages subpaths)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => {
        console.log('TinyTummy Service Worker registered successfully:', reg.scope);
      })
      .catch((err) => {
        console.error('TinyTummy Service Worker registration failed:', err);
      });
  });
}
