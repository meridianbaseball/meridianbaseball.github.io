import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CoachGate } from './components/CoachGate';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CoachGate coachPage={window.location.pathname.endsWith('/staff.html')}><App /></CoachGate>
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller;
    void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    // A new version finished installing. Offer a reload instead of swapping the screen mid-session.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) window.dispatchEvent(new Event('app-update-ready'));
    });
  });
}
// Ask the browser to keep this app's data instead of clearing it under storage pressure.
void navigator.storage?.persist?.();
