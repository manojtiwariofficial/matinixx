import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register the MATINIXX Smart TV & Web PWA Service Worker for auto-updates & offline shell
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
