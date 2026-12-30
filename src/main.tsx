import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { initCloud } from './data/cloud';
import { ensureDefaults } from './data/db';
import './styles.css';

// Deja la app guardada en el celular para que abra sin conexión, y se actualiza sola.
registerSW({ immediate: true });

// Pide al navegador que no borre los datos si le falta espacio.
navigator.storage?.persist?.();

// La primera vez carga los ejercicios típicos y las combinaciones de siempre.
// Después se conecta con la nube, si hay una cuenta abierta en este celular.
ensureDefaults()
  .catch((e) => console.error('No se pudieron cargar los ejercicios iniciales', e))
  .finally(initCloud);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
