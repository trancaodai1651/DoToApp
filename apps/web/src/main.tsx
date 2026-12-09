import React from 'react';
import { createRoot } from 'react-dom/client';
import { Workspace } from '../../../packages/ui/workspace.js';
import './styles.css';
import './glass.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><Workspace /></React.StrictMode>);
