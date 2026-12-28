import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { loadLaterParts } from './components/LaterParts.jsx';
import { TripProvider } from './store/TripContext.jsx';

// Only the hosted copy works without a signal. On the laptop, a saved copy would hide an edit.
function keepOffline() {
  navigator.serviceWorker.register('./sw.js');
  const saveNotes = () => navigator.serviceWorker.ready.then(worker => worker.active?.postMessage('save-notes'));
  navigator.serviceWorker.addEventListener('controllerchange', saveNotes);
  saveNotes();
}

function afterFirstScreen() {
  loadLaterParts();
  if (import.meta.env.PROD && 'serviceWorker' in navigator) keepOffline();
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TripProvider>
      <App onFirstScreen={afterFirstScreen} />
    </TripProvider>
  </StrictMode>,
);
