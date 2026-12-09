import React from 'react';
import { createRoot } from 'react-dom/client';
import { Workspace } from '../../../packages/ui/workspace.js';
import { SharedGuest } from '../../../packages/ui/shared-guest.js';
import './styles.css';
import './glass.css';

const share=window.location.hash.match(/^#share=([A-Za-z0-9_-]{43})$/)?.[1];
createRoot(document.getElementById('root')!).render(<React.StrictMode>{share?<SharedGuest shareKey={share}/>:<Workspace/>}</React.StrictMode>);
