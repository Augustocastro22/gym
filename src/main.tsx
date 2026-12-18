import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import './styles.css';

// Deja la app guardada en el celular para que abra sin conexión, y se actualiza sola.
registerSW({ immediate: true });

// Pide al navegador que no borre los datos si le falta espacio.
navigator.storage?.persist?.();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
