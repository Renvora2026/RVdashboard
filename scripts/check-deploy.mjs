#!/usr/bin/env node
/**
 * Post-deployment verification script for Renvora EMS frontend & backend.
 * Usage:
 *   node scripts/check-deploy.mjs --frontend https://dashboard.renvoratech.com --backend https://your-temp.hostingersite.com
 */

const parseArgs = (argv) => {
  const opts = {
    frontend: process.env.FRONTEND_URL || 'https://dashboard.renvoratech.com',
    backend: process.env.BACKEND_URL || '',
    timeoutMs: 12000,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--frontend' && argv[i + 1]) {
      opts.frontend = argv[++i];
    } else if (arg === '--backend' && argv[i + 1]) {
      opts.backend = argv[++i];
    } else if (arg === '--timeout' && argv[i + 1]) {
      opts.timeoutMs = Number(argv[++i]) || opts.timeoutMs;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    }
  }

  return opts;
};

const normalizeBaseUrl = (value) => {
  const url = new URL(value);
  return url.origin + url.pathname.replace(/\/+$/, '');
};

const fetchWithTimeout = async (url, options = {}, timeoutMs = 12000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const recordResult = (results, status, name, detail, hint = '') => {
  results.push({ status, name, detail, hint });
  const icon = status === 'PASS' ? '[PASS]' : status === 'WARN' ? '[WARN]' : '[FAIL]';
  console.log(`${icon} ${name}: ${detail}`);
  if (hint) {
    console.log(`       -> ${hint}`);
  }
};

const checkBackendHealth = async (backendBase, timeoutMs, results) => {
  const healthUrl = `${backendBase}/api/health`;
  try {
    const res = await fetchWithTimeout(healthUrl, {}, timeoutMs);
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }

    if (res.status === 503) {
      recordResult(
        results,
        'FAIL',
        'Backend Health',
        `HTTP 503 Service Unavailable at ${healthUrl}`,
        'Node.js crashed on startup or Entry File is wrong. Check backend/logs/startup-error.log or Hostinger stderr.log, and ensure Entry File is server.cjs.'
      );
      return;
    }

    if (!res.ok || !json) {
      recordResult(
        results,
        'FAIL',
        'Backend Health',
        `HTTP ${res.status} at ${healthUrl} (${text.slice(0, 140)})`,
        'Check MYSQL_* environment variables and Hostinger runtime logs.'
      );
      return;
    }

    recordResult(
      results,
      'PASS',
      'Backend Health',
      `HTTP 200 (${json.message || 'ok'}, database=${json.database || 'unknown'})`
    );

    if (json.storageReady) {
      recordResult(results, 'PASS', 'Attachment Storage', 'UPLOAD_DIR exists and is writable');
    } else {
      recordResult(
        results,
        'FAIL',
        'Attachment Storage',
        'storageReady=false',
        'Check UPLOAD_DIR in Hostinger environment variables (use a writable absolute path like /home/<username>/renvora_uploads/chat).'
      );
    }
  } catch (err) {
    recordResult(
      results,
      'FAIL',
      'Backend Health',
      `Request failed: ${err.message}`,
      'Verify the backend temporary domain URL, SSL status, and network reachability.'
    );
  }
};

const checkBackendCors = async (backendBase, frontendOrigin, timeoutMs, results) => {
  try {
    const res = await fetchWithTimeout(
      `${backendBase}/api/health`,
      { headers: { Origin: frontendOrigin } },
      timeoutMs
    );
    const allowOrigin = res.headers.get('access-control-allow-origin');
    if (allowOrigin === frontendOrigin || allowOrigin === '*') {
      recordResult(results, 'PASS', 'Backend CORS', `Access-Control-Allow-Origin: ${allowOrigin}`);
    } else {
      recordResult(
        results,
        'FAIL',
        'Backend CORS',
        `Expected ${frontendOrigin}, got "${allowOrigin || 'none'}"`,
        `Set CORS_ORIGIN=${frontendOrigin} in Hostinger backend environment variables and redeploy.`
      );
    }
  } catch (err) {
    recordResult(results, 'FAIL', 'Backend CORS', `Request failed: ${err.message}`);
  }
};

const checkBackendAuthRoute = async (backendBase, timeoutMs, results) => {
  try {
    const res = await fetchWithTimeout(`${backendBase}/api/auth/me`, {}, timeoutMs);
    if (res.status === 401) {
      recordResult(results, 'PASS', 'Backend Auth Route', 'GET /api/auth/me returned 401 as expected');
    } else if (res.status === 503) {
      recordResult(results, 'FAIL', 'Backend Auth Route', 'Returned 503 Service Unavailable');
    } else {
      recordResult(
        results,
        'WARN',
        'Backend Auth Route',
        `Unexpected HTTP ${res.status} on /api/auth/me`
      );
    }
  } catch (err) {
    recordResult(results, 'FAIL', 'Backend Auth Route', `Request failed: ${err.message}`);
  }
};

const checkSocketIo = async (backendBase, frontendOrigin, timeoutMs, results) => {
  const socketUrl = `${backendBase}/socket.io/?EIO=4&transport=polling`;
  try {
    const res = await fetchWithTimeout(
      socketUrl,
      { headers: { Origin: frontendOrigin } },
      timeoutMs
    );
    const body = await res.text();
    if (res.ok && body.startsWith('0{')) {
      recordResult(results, 'PASS', 'Socket.IO Handshake', 'Polling transport responded with open packet');
    } else {
      recordResult(
        results,
        'FAIL',
        'Socket.IO Handshake',
        `HTTP ${res.status} (${body.slice(0, 120)})`,
        'Check CORS_ORIGIN and verify Node.js proxy supports /socket.io requests.'
      );
    }
  } catch (err) {
    recordResult(results, 'FAIL', 'Socket.IO Handshake', `Request failed: ${err.message}`);
  }
};

const checkFrontend = async (frontendBase, backendBase, timeoutMs, results) => {
  let html = '';
  try {
    const res = await fetchWithTimeout(`${frontendBase}/`, {}, timeoutMs);
    html = await res.text();
    if (res.ok && html.includes('<div id="root">')) {
      recordResult(results, 'PASS', 'Frontend Root', `HTTP ${res.status} returned Vite React HTML`);
    } else {
      recordResult(
        results,
        'FAIL',
        'Frontend Root',
        `HTTP ${res.status} (missing <div id="root">)`,
        'Confirm FTP deploy uploaded frontend/dist/ contents into the dashboard.renvoratech.com folder.'
      );
    }
  } catch (err) {
    recordResult(
      results,
      'FAIL',
      'Frontend Root',
      `Request failed: ${err.message}`,
      'Verify DNS, SSL, and subdomain setup for dashboard.renvoratech.com.'
    );
    return;
  }

  // Check SPA rewrite (.htaccess)
  try {
    const spaRes = await fetchWithTimeout(`${frontendBase}/login`, {}, timeoutMs);
    const spaHtml = await spaRes.text();
    if (spaRes.ok && spaHtml.includes('<div id="root">')) {
      recordResult(results, 'PASS', 'Frontend SPA Routing', 'Deep link /login served index.html (200)');
    } else {
      recordResult(
        results,
        'FAIL',
        'Frontend SPA Routing',
        `GET /login returned HTTP ${spaRes.status}`,
        'Make sure frontend/public/.htaccess was uploaded to the subdomain root folder on Hostinger.'
      );
    }
  } catch (err) {
    recordResult(results, 'FAIL', 'Frontend SPA Routing', `Request failed: ${err.message}`);
  }

  // Inspect built JS bundle for baked-in VITE_API_URL
  const scriptMatch = html.match(/src=["']([^"']*\/assets\/[^"']+\.js)["']/i);
  if (!scriptMatch) {
    recordResult(results, 'WARN', 'Frontend API Bundle', 'Could not locate built JS asset in index.html');
    return;
  }

  const assetUrl = new URL(scriptMatch[1], `${frontendBase}/`).toString();
  try {
    const jsRes = await fetchWithTimeout(assetUrl, {}, timeoutMs);
    const jsCode = await jsRes.text();
    if (backendBase) {
      const expectedApi = `${backendBase}/api`;
      if (jsCode.includes(expectedApi)) {
        recordResult(results, 'PASS', 'Frontend API URL', `Built bundle references ${expectedApi}`);
      } else if (jsCode.includes('localhost:5000')) {
        recordResult(
          results,
          'FAIL',
          'Frontend API URL',
          'Built bundle still references localhost:5000',
          `Set GitHub Actions Variable VITE_API_URL=${expectedApi} and re-run the frontend workflow.`
        );
      } else {
        recordResult(
          results,
          'FAIL',
          'Frontend API URL',
          `Built bundle does not contain ${expectedApi}`,
          `Set GitHub Actions Variable VITE_API_URL=${expectedApi} and re-run the frontend workflow.`
        );
      }
    }
  } catch (err) {
    recordResult(results, 'WARN', 'Frontend API URL', `Could not fetch ${assetUrl}: ${err.message}`);
  }
};

const main = async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || (!opts.backend && !opts.frontend)) {
    console.log(
      'Usage:\n  node scripts/check-deploy.mjs --frontend https://dashboard.renvoratech.com --backend https://<temp-domain>'
    );
    process.exit(opts.help ? 0 : 1);
  }

  const frontendBase = opts.frontend ? normalizeBaseUrl(opts.frontend) : '';
  const backendBase = opts.backend ? normalizeBaseUrl(opts.backend) : '';
  const frontendOrigin = frontendBase ? new URL(frontendBase).origin : '*';

  console.log('Checking deployed EMS services...');
  if (frontendBase) console.log(`  Frontend: ${frontendBase}`);
  if (backendBase) console.log(`  Backend:  ${backendBase}`);
  console.log('');

  const results = [];

  if (backendBase) {
    await checkBackendHealth(backendBase, opts.timeoutMs, results);
    if (frontendBase) {
      await checkBackendCors(backendBase, frontendOrigin, opts.timeoutMs, results);
      await checkSocketIo(backendBase, frontendOrigin, opts.timeoutMs, results);
    }
    await checkBackendAuthRoute(backendBase, opts.timeoutMs, results);
  } else {
    recordResult(
      results,
      'WARN',
      'Backend Checks',
      'Skipped because --backend URL was not provided',
      'Pass --backend https://<your-temp-domain> to test backend health, CORS, storage, and Socket.IO.'
    );
  }

  if (frontendBase) {
    await checkFrontend(frontendBase, backendBase, opts.timeoutMs, results);
  }

  const failures = results.filter((r) => r.status === 'FAIL').length;
  const warnings = results.filter((r) => r.status === 'WARN').length;
  console.log(`\nSummary: ${results.length - failures - warnings} passed, ${warnings} warning(s), ${failures} failed.`);
  process.exit(failures > 0 ? 1 : 0);
};

main().catch((err) => {
  console.error('Deployment check crashed:', err);
  process.exit(1);
});
