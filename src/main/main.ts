/* eslint global-require: off, no-console: off, promise/always-return: off */

/**
 * This module executes inside of electron's main process. You can start
 * electron renderer process from here and communicate with the other processes
 * through IPC.
 *
 * When running `npm run build`, this file is compiled to
 * `./release/app/dist/main/main.js` using electron-vite.
 */
import path from 'path';
import {
  app,
  BrowserWindow,
  shell,
  ipcMain,
  Tray,
  Menu,
  clipboard,
  globalShortcut,
  nativeTheme,
} from 'electron';
import log from 'electron-log';
import Store from 'electron-store';

import MenuBuilder from './menu';
import { resolveHtmlPath, getAssetPath } from './path';
import { createTray } from './tray';
import startAutoUpdates from './updates';
import {
  CI,
  DEBUG_PROD,
  HIDE_WINDOW,
  NODE_ENV,
  START_MINIMIZED,
  UPGRADE_EXTENSIONS,
} from './constants';
import { startClipboardTracker } from './clipboard';
import ClipHistoryDB from './database/clip-history';
import { ConfigOptions, ConfigOptionsSchema } from '../shared/config';
import { setStoreHandlers } from './store/store';

// Disable hardware acceleration on Linux CI runs.
if (CI === 'true' && process.platform === 'linux') {
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-software-rasterizer');
  app.disableHardwareAcceleration();
}

let mainWindow: BrowserWindow | null = null;

ipcMain.handle('health-check', () => 'ok');

if (NODE_ENV === 'production') {
  process.setSourceMapsEnabled(true);
}

if (app.isPackaged) {
  app.setName('cb');
} else {
  app.setName('cb-dev');
}

if (process.env['CB_TEST_USER_DATA']) {
  app.setPath('userData', path.resolve(process.env['CB_TEST_USER_DATA']));
}

const isDebug = NODE_ENV === 'development' || DEBUG_PROD === 'true';
if (isDebug) {
  void import('electron-debug')
    .then(({ default: debug }) => debug())
    .catch(console.error);
}

const installExtensions = async () => {
  const { installExtension, REACT_DEVELOPER_TOOLS } =
    await import('electron-devtools-installer');
  return installExtension(REACT_DEVELOPER_TOOLS, {
    forceDownload: UPGRADE_EXTENSIONS === 'true',
  }).catch(console.log);
};

/* --------------------------- Configuration Store -------------------------- */
const configStore = new Store({
  name: 'config',
  schema: ConfigOptionsSchema,
  rootSchema: { additionalProperties: false },
});
setStoreHandlers(ipcMain, 'config', configStore);

ipcMain.handle('open-config-file', () => {
  return shell.openPath(path.join(app.getPath('userData'), 'config.json'));
});

/* --------------------------- Snippet Store -------------------------- */
const snippetsStore = new Store({
  name: 'snippets',
  rootSchema: { additionalProperties: { type: 'string' } },
});
setStoreHandlers(ipcMain, 'snippets', snippetsStore);

ipcMain.handle('open-snippets-file', () => {
  return shell.openPath(path.join(app.getPath('userData'), 'snippets.json'));
});
/* -------------------------------------------------------------------------- */

const createWindow = async (
  config: Store<ConfigOptions>,
  options: { showOnReady?: boolean } = {},
) => {
  if (isDebug) {
    await installExtensions();
  }

  const width = config.get('windowSize.width');
  const height = config.get('windowSize.height');

  mainWindow = new BrowserWindow({
    width: isDebug ? 1024 : width,
    height: height,
    icon: getAssetPath('icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.webContents.on('preload-error', (_event, preloadPath, error) => {
    log.error(`Failed to load preload script at ${preloadPath}`, error);
  });

  mainWindow.on('ready-to-show', () => {
    if (!mainWindow) {
      throw new Error('"mainWindow" is not defined');
    }

    if (START_MINIMIZED === 'true' && options.showOnReady !== true) {
      mainWindow.minimize();
    } else if (options.showOnReady ?? HIDE_WINDOW !== 'true') {
      mainWindow.show();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const menuBuilder = new MenuBuilder(mainWindow);
  menuBuilder.buildMenu();

  // Open urls in the user's browser
  mainWindow.webContents.setWindowOpenHandler((edata) => {
    shell.openExternal(edata.url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(resolveHtmlPath('index.html'));
};

function reportWindowError(error: unknown) {
  log.error('Failed to create the application window', error);
  mainWindow?.destroy();
  mainWindow = null;
}

function onActivate() {
  // Reopening a macOS window must not initialize another updater.
  showWindowFromTray(configStore);
}

let tray: Tray | null = null;
let stopClipboardTracker: (() => void) | null = null;

app.on('before-quit', () => {
  tray?.destroy();
  stopClipboardTracker?.();
});

app.on('window-all-closed', () => {
  // The app remains running in the background for tray/clipboard monitoring.
  // The user must choose Quit from the tray or menu to fully exit.
});

function showWindowFromTray(config: Store<ConfigOptions>) {
  if (mainWindow === null) {
    void createWindow(config, { showOnReady: true }).catch(reportWindowError);
  } else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
}

function initializeGlobalShortcuts(config: Store<ConfigOptions>) {
  globalShortcut.register('CommandOrControl+Shift+D', async () => {
    await createWindow(config);
  });
}

app
  .whenReady()
  .then(async () => {
    nativeTheme.themeSource = configStore.get('theme') ?? 'system';
    configStore.onDidChange('theme', (theme) => {
      nativeTheme.themeSource = theme ?? 'system';
    });

    const clipboardHistoryDbPath = path.join(
      app.getPath('userData'),
      'clip-history.db',
    );

    const clipHistoryDB = new ClipHistoryDB(
      clipboardHistoryDbPath,
      configStore.get('maxHistory'),
    );

    ipcMain.handle('load-clip-history', async () => {
      try {
        return clipHistoryDB.getAllClips();
      } catch (error) {
        console.error('Database fetch failed:', error);
        throw error;
      }
    });

    ipcMain.on('add-to-clipboard', async (_, content) => {
      try {
        await clipboard.writeText(content);
      } catch (e) {
        console.error('Failed to add to clipboard', e);
      }
    });

    await createWindow(configStore);
    ipcMain.on('change-theme', async (_, theme) => {
      try {
        configStore.set('theme', theme);
      } catch (e) {
        console.error('Failed to change theme', e);
      }
    });

    tray = createTray({
      Tray,
      Menu,
      getAssetPath,
      platform: process.platform,
      onShow: () => showWindowFromTray(configStore),
      onQuit: () => app.quit(),
    });

    stopClipboardTracker = await startClipboardTracker({
      readText: clipboard.readText,
      addToHistory: (content: string) => {
        const newClip = clipHistoryDB.addClip(content);
        mainWindow?.webContents.send('update-clip-history', newClip);
      },
    });

    initializeGlobalShortcuts(configStore);
    startAutoUpdates();
    app.on('activate', onActivate);
  })
  .catch((error: unknown) => {
    reportWindowError(error);
    app.quit();
  });
