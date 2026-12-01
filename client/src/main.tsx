import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installSoundtrack } from './audio/soundtrack';
import './index.css';

// Installed outside React so the music can never restart on a re-render.
installSoundtrack();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
