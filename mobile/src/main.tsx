import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import '@fontsource-variable/instrument-sans';
import './index.css';
import App from './App';
import { initNative } from './lib/env';
import { initDeepLinks } from './lib/deeplink';

void initNative();
void initDeepLinks();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>
);
