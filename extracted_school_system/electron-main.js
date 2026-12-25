import { app, BrowserWindow, ipcMain, dialog, shell, screen } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

// Set production environment if packaged
if (app.isPackaged) {
  process.env.NODE_ENV = 'production';
}

// Isolate Portable build storage beside the Portable .exe so multiple portable copies
// (e.g., School Admin vs Directorate Staffing vs Teacher) never mix or inherit uninstalled Setup data.
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  try {
    const portableDataDir = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'ThePrincipal_Data');
    fs.mkdirSync(portableDataDir, { recursive: true });
    app.setPath('userData', portableDataDir);
  } catch (_) {}
}

app.commandLine.appendSwitch('allow-file-access-from-files');
app.commandLine.appendSwitch('disable-web-security');
app.commandLine.appendSwitch('disable-site-isolation-trials');
app.commandLine.appendSwitch('high-dpi-support', '1');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Start the internal API server safely in background without blocking UI
try {
  const serverPath = path.join(__dirname, 'dist', 'server.cjs');
  const localServerPath = path.join(__dirname, 'server.cjs');
  if (fs.existsSync(serverPath)) {
    import(serverPath).catch(() => {});
  } else if (fs.existsSync(localServerPath)) {
    import(localServerPath).catch(() => {});
  }
} catch (error) {}

function createWindow() {
  const appIconPath = path.join(__dirname, 'public', 'logo.png');
  const fallbackIconPath = path.join(__dirname, 'build', 'icon.png');
  const iconPath = fs.existsSync(appIconPath) ? appIconPath : fallbackIconPath;
  const preloadPath = path.join(__dirname, 'preload.cjs');

  // Obtain primary display work area to support all Windows scaling factors (100%, 125%, 150%, 175%, 200%, 250%)
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: workAreaWidth, height: workAreaHeight } = primaryDisplay.workAreaSize;

  // Responsive default dimensions bounded safely within current work area
  const idealWidth = 1280;
  const idealHeight = 820;

  const initialWidth = Math.min(idealWidth, Math.max(768, Math.floor(workAreaWidth * 0.96)));
  const initialHeight = Math.min(idealHeight, Math.max(520, Math.floor(workAreaHeight * 0.94)));

  let appVersion = '8.0.5';
  try {
    const pkgPath = path.join(__dirname, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkgData = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      if (pkgData?.version) appVersion = pkgData.version;
    }
  } catch (_) {}

  const win = new BrowserWindow({
    width: initialWidth,
    height: initialHeight,
    minWidth: 720,
    minHeight: 480,
    center: true,
    title: `نظام الإدارة المدرسية المتكامل - The Principal v${appVersion} Super Edition`,
    icon: iconPath,
    backgroundColor: '#f8fafc',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: false,
      webSecurity: false,
      allowRunningInsecureContent: true,
      preload: fs.existsSync(preloadPath) ? preloadPath : undefined
    }
  });

  // Automatically maximize on compact or high-DPI scaled displays (e.g. 2560x1600 at 200% scale = 1280x800 logical viewport)
  // so that all UI elements, modals, and buttons are fully visible and comfortable
  if (workAreaWidth <= 1366 || workAreaHeight <= 840) {
    win.maximize();
  }

  win.once('ready-to-show', () => {
    win.show();
  });

  if (fs.existsSync(iconPath)) {
    win.setIcon(iconPath);
  }

  // Determine the best file/URL to load
  const distIndexPath = path.join(__dirname, 'dist', 'index.html');
  const rootIndexPath = path.join(__dirname, 'index.html');

  if (fs.existsSync(distIndexPath)) {
    win.loadFile(distIndexPath);
  } else if (fs.existsSync(rootIndexPath)) {
    win.loadFile(rootIndexPath);
  } else {
    win.loadURL('http://localhost:3000');
  }

  // Handle load failure with automatic fallback
  win.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    if (fs.existsSync(distIndexPath)) {
      win.loadFile(distIndexPath);
    }
  });
}

// IPC Handlers for external print file chooser
ipcMain.handle('select-external-print-file', async () => {
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'اختر ملف الطباعة الخارجي الخاص بك',
      properties: ['openFile'],
      filters: [
        { name: 'مستندات وتطبيقات', extensions: ['exe', 'pdf', 'docx', 'doc', 'txt', 'bat'] },
        { name: 'جميع الملفات', extensions: ['*'] }
      ]
    });
    if (canceled || filePaths.length === 0) return null;
    return filePaths[0];
  } catch (e) {
    return null;
  }
});

ipcMain.handle('open-external-print-file', async (event, filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      await shell.openPath(filePath);
      return true;
    }
  } catch (e) {}
  return false;
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
