import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { TripProvider } from './store/TripContext.jsx';
import 'leaflet/dist/leaflet.css';
import './styles/map.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <TripProvider>
      <App />
    </TripProvider>
  </StrictMode>,
);

// Only the hosted copy works without a signal. On the laptop, a saved copy would hide an edit.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
  const saveNotes = () => navigator.serviceWorker.ready.then(worker => worker.active?.postMessage('save-notes'));
  navigator.serviceWorker.addEventListener('controllerchange', saveNotes);
  saveNotes();
}
