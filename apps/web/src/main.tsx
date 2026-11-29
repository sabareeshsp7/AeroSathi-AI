import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './Workspace';
import { initializePwa } from './pwa-registration';
import './theme.css';
import './environment/dashboard.css';
import './household/household.css';
import './assistant/assistant.css';
import './planning/planning.css';
import './transport/transport.css';
import './intelligence/intelligence.css';
import './phase10.css';

initializePwa();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
