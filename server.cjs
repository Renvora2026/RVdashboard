const fs = require('fs');
const path = require('path');

const logStartupError = (label, err) => {
  const details = err && err.stack ? err.stack : String(err);
  const entry = `[${new Date().toISOString()}] ${label}\n${details}\n\n`;
  console.error(entry);

  try {
    const logDir = path.resolve(__dirname, 'backend', 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(path.join(logDir, 'startup-error.log'), entry, 'utf8');
  } catch {
    // Ignore file logging errors if the filesystem is read-only
  }
};

process.on('uncaughtException', (err) => {
  logStartupError('Uncaught exception in backend startup:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logStartupError('Unhandled rejection in backend startup:', reason);
  process.exit(1);
});

import('./backend/server.js').catch((err) => {
  logStartupError('Failed to load ./backend/server.js:', err);
  process.exit(1);
});
