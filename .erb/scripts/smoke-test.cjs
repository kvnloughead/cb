const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

// Isolated profile so UI checks never touch the developer's real stores.
const userDataPath = fs.mkdtempSync(path.join(os.tmpdir(), 'cb-smoke-'));

const port = Number(process.env.SMOKE_PORT || 1213);
const debugPort = Number(process.env.SMOKE_DEBUG_PORT || 9335);
const windows = process.platform === 'win32';
const child = spawn(
  windows ? 'npm.cmd' : 'npm',
  [
    'run',
    'dev',
    '--',
    '--remoteDebuggingPort',
    String(debugPort),
    ...(process.env.CI && process.platform === 'linux' ? ['--noSandbox'] : []),
  ],
  {
    detached: !windows,
    shell: windows,
    env: {
      ...process.env,
      PORT: String(port),
      CB_TEST_USER_DATA: userDataPath,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);
let output = '';
let exited = false;
let socket;
child.stdout.on('data', (data) => {
  output += data;
});
child.stderr.on('data', (data) => {
  output += data;
});
child.on('exit', () => {
  exited = true;
});
child.on('error', (error) => {
  output += error.stack;
  exited = true;
});
// On Windows the child is a cmd.exe wrapper, so its 'exit' says nothing about
// Electron. 'close' also waits for descendants that inherited its output pipes.
const closed = new Promise((resolve) => {
  child.on('close', () => resolve(true));
});

async function waitFor(check, description) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (exited) throw new Error(`npm start exited before ${description}`);
    const value = await check();
    if (value) return value;
    await delay(250);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function main() {
  const target = await waitFor(async () => {
    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await response.json();
      return targets.find(
        (entry) =>
          entry.type === 'page' &&
          entry.url.startsWith(`http://localhost:${port}`),
      );
    } catch {
      return null;
    }
  }, 'Electron renderer');

  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const requests = new Map();
  const exceptions = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown')
      exceptions.push(message.params);
    if (requests.has(message.id)) {
      requests.get(message.id)(message);
      requests.delete(message.id);
    }
  });
  function send(method, params = {}) {
    id += 1;
    const requestId = id;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        requests.delete(requestId);
        reject(new Error(`Timed out: ${method}`));
      }, 15_000);
      requests.set(requestId, (message) => {
        clearTimeout(timeout);
        if (message.error || message.result?.exceptionDetails) {
          reject(new Error(JSON.stringify(message)));
        } else resolve(message.result);
      });
      socket.send(JSON.stringify({ id: requestId, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    return result.result.value;
  }
  await send('Runtime.enable');
  // Chromium drops dispatched key events (but not insertText) while the window
  // is hidden or covered. This keeps the page visible and focused regardless.
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });

  await waitFor(
    () =>
      evaluate('typeof window.electron?.ipcRenderer?.invoke === "function"'),
    'preload IPC bridge',
  );
  assert.equal(
    await evaluate('window.electron.ipcRenderer.invoke("health-check")'),
    'ok',
  );

  console.log('Electron startup passed.');

  await smokeDeleteSnippet({ evaluate, send });

  assert.deepEqual(exceptions, []);
  console.log('Smoke tests passed: no renderer exceptions.');
}

/**
 * Drives the command palette's "Delete snippet" command end to end: seeds
 * snippets, starts from the history page, types a partial key, checks the
 * snippets list previews the matches, Tab-completes the key, deletes it
 * through the UI, and verifies the store no longer has it.
 */
async function smokeDeleteSnippet({ evaluate, send }) {
  const key = 'smoke-delete-snippet';
  const keptKey = 'smoke-kept-snippet';

  // The preload bridge exists before the app renders. Seed and reload only
  // after the first load, as reloading during it would abort loadURL.
  await waitFor(
    () =>
      evaluate(
        'document.readyState === "complete" && !!document.querySelector("nav a")',
      ),
    'initial render',
  );
  await evaluate(`Promise.all([
    window.electron.snippetsStoreClient.set(${JSON.stringify(key)}, 'doomed'),
    window.electron.snippetsStoreClient.set(${JSON.stringify(keptKey)}, 'kept'),
  ])`);
  // Reload so the renderer's snippets context picks up the seeded data.
  // Mark the old document and wait for a rendered one without the mark. The
  // reload is deferred, as navigating can abort the evaluate that started it.
  await evaluate(
    'window.smokeStaleDocument = true; setTimeout(() => location.reload()); true',
  );
  await waitFor(
    () =>
      evaluate(
        '!window.smokeStaleDocument && !!document.querySelector("nav a")',
      ).catch(() => false), // evaluate can fail while documents are swapped
    'reloaded renderer',
  );

  const click = (selector, text) =>
    evaluate(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .find((node) => ${text ? `node.textContent.includes(${JSON.stringify(text)})` : 'true'});
      if (!el) return false;
      el.click();
      return true;
    })()`);

  const listedKeys = () =>
    evaluate(`Array.from(
      document.querySelectorAll('.snippet-list li .key'),
      (el) => el.textContent,
    )`);

  // Start on the history page: snippet commands should switch to snippets.
  await waitFor(() => click('nav a', 'History'), 'history nav link');
  await waitFor(
    () =>
      evaluate(
        'document.querySelector("h1")?.textContent === "History" && !document.querySelector(".snippet-list")',
      ),
    'history page',
  );

  await waitFor(
    () => click('.command-palette button', 'Open Command Palette'),
    'command palette trigger',
  );
  await waitFor(
    () => click('[cmdk-item]', 'Delete snippet'),
    'Delete snippet command',
  );
  // The route change can commit after the modal opens, so wait for the page,
  // and a tick for its mount effects. Don't focus the input here: the app must.
  await waitFor(
    () =>
      evaluate(`new Promise((resolve) => setTimeout(() => resolve(
        document.querySelector('h1')?.textContent === 'Snippets' &&
          !!document.activeElement?.matches('.snippet-modal.open #key-input'),
      )))`),
    'focused key input on snippets page',
  );
  assert.equal(
    await evaluate('document.querySelector("#value-input") === null'),
    true,
    'Delete mode should not show the value input',
  );

  // Both seeded keys share the 'smoke-' prefix.
  const waitForKeyValue = (value, description) =>
    waitFor(
      () =>
        evaluate(
          `document.querySelector('#key-input')?.value === ${JSON.stringify(value)}`,
        ),
      description,
    );
  await send('Input.insertText', { text: 'smoke-' });
  await waitForKeyValue('smoke-', 'typed key prefix');
  await waitFor(async () => {
    const keys = await listedKeys();
    return keys.length === 2 && keys.every((k) => k.startsWith('smoke-'));
  }, 'snippets list filtered to typed prefix');

  await send('Input.insertText', { text: 'd' });
  await waitForKeyValue('smoke-d', 'typed partial key');
  for (const type of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', {
      type,
      key: 'Tab',
      code: 'Tab',
      windowsVirtualKeyCode: 9,
    });
  }
  await waitForKeyValue(key, 'Tab-completed snippet key');
  assert.equal(
    await evaluate(
      'document.activeElement === document.querySelector("#key-input")',
    ),
    true,
    'Tab should keep focus in the key input',
  );
  assert.deepEqual(await listedKeys(), [key]);
  assert.equal(
    await evaluate('document.querySelector("#key-input").getAttribute("role")'),
    'combobox',
  );
  assert.match(
    await evaluate(
      'document.querySelector("[role=status]")?.textContent ?? ""',
    ),
    /Completed to/,
    'Tab completion should be announced',
  );
  assert.equal(
    await evaluate(
      'document.querySelector(".snippet-list li.exact-match .key")?.textContent',
    ),
    key,
    'The exactly matching snippet should be highlighted',
  );
  // Submit with Mod+Enter (Command on macOS, Control elsewhere)
  for (const type of ['rawKeyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', {
      type,
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      modifiers: process.platform === 'darwin' ? 4 : 2,
    });
  }

  await waitFor(
    () =>
      evaluate(
        `document.querySelector('dialog[open] h3')?.textContent === ${JSON.stringify(`Delete snippet "${key}"?`)}`,
      ),
    'delete confirmation prompt',
  );
  await click('dialog[open] button[type="submit"]');

  await waitFor(
    () =>
      evaluate(
        `window.electron.snippetsStoreClient.has(${JSON.stringify(key)}).then((has) => !has)`,
      ),
    'snippet removed from store',
  );
  assert.equal(
    await evaluate(
      `window.electron.snippetsStoreClient.has(${JSON.stringify(keptKey)})`,
    ),
    true,
    'Deleting one snippet should not remove others',
  );
  await waitFor(
    () => evaluate('document.querySelector(".snippet-modal") === null'),
    'snippet modal to close',
  );
  console.log('Delete snippet command passed.');
}

main()
  .finally(async () => {
    socket?.close();
    if (windows) {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
      // taskkill can return before the processes have released the profile.
      const didClose = await Promise.race([
        closed,
        delay(10_000, false, { ref: false }),
      ]);
      if (!didClose) {
        console.warn('Timed out waiting for Electron processes to close.');
        // Don't let a surviving process's pipes keep this script alive.
        child.stdout.destroy();
        child.stderr.destroy();
        child.unref();
      }
    } else if (child.pid) {
      for (const signal of ['SIGTERM', 'SIGKILL']) {
        try {
          process.kill(-child.pid, signal);
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
        if (signal === 'SIGTERM') await delay(1000);
      }
    }
    // Windows can hold file locks briefly after a process is gone.
    await fs.promises.rm(userDataPath, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
  })
  .catch((error) => {
    console.error(error);
    console.error(output);
    process.exitCode = 1;
  });
