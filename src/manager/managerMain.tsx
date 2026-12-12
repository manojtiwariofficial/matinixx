import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ManagerApp } from './ManagerApp';
import '../index.css';

createRoot(document.getElementById('manager-root')!).render(
  <StrictMode>
    <ManagerApp />
  </StrictMode>
);
