import { app, BrowserWindow, screen, ipcMain, dialog } from 'electron';
import { join } from 'path';
import { spawn } from 'child_process';
import * as fs from 'fs';
import Store from 'electron-store';

const store = new Store();

function getHwpExePath(): string | null {
  const commonPaths = [
    'C:\\Program Files (x86)\\Hnc\\Office 2024\\HOffice130\\Bin\\Hwp.exe',
    'C:\\Program Files (x86)\\Hnc\\Office 2022\\HOffice120\\Bin\\Hwp.exe',
    'C:\\Program Files (x86)\\Hnc\\Office 2020\\HOffice110\\Bin\\Hwp.exe',
    'C:\\Program Files (x86)\\Hnc\\Office 2018\\HOffice100\\Bin\\Hwp.exe',
    'C:\\Program Files\\Hnc\\Office 2024\\HOffice130\\Bin\\Hwp.exe',
    'C:\\Program Files\\Hnc\\Office 2022\\HOffice120\\Bin\\Hwp.exe',
    'C:\\Program Files\\Hnc\\Office 2020\\HOffice110\\Bin\\Hwp.exe',
    'C:\\Program Files\\Hnc\\Office 2018\\HOffice100\\Bin\\Hwp.exe',
  ];
  for (const p of commonPaths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { PythonWorker } from './core/python-worker';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { HwpWatcherController } from './core/hwp-watcher';
import { AgentSessionService } from './core/agent-service';

let mainWindow: BrowserWindow | null = null;
let widgetWindow: BrowserWindow | null = null;
let targetSnap: { x: number; y: number; height: number } | null = null;
let pollingInterval: NodeJS.Timeout | null = null;

function startGlobalHeartbeatPolling() {
  if (pollingInterval) return;
  pollingInterval = setInterval(async () => {
    try {
      const res = await PythonWorker.getInstance().registerWorkerJob('check_connection', 'hwp', {});
      if (res && res.status === 'connected' && mainWindow) {
        const fileName = res.doc_name.replace(/^.*[\\\/]/, '');
        mainWindow.webContents.send('hwp:documentInfo', { hwnd: res.doc_name, name: fileName });
      } else if (mainWindow) {
        mainWindow.webContents.send('hwp:disconnected');
      }
    } catch (e) {
      if (mainWindow) mainWindow.webContents.send('hwp:disconnected');
    }
  }, 2000);
  console.log('[Main] 🚀 Global Heartbeat Polling Engine Activated.');
}

function showWidgetWindow(x: number, y: number) {
  if (widgetWindow) {
    widgetWindow.setBounds({ x, y, width: 280, height: 100 });
    widgetWindow.showInactive();
    return;
  }
  widgetWindow = new BrowserWindow({
    width: 280, height: 100, x, y,
    show: false, frame: false, transparent: true, alwaysOnTop: true, resizable: false, skipTaskbar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js') }
  });
  const url = process.env['ELECTRON_RENDERER_URL'] ? `${process.env['ELECTRON_RENDERER_URL']}#/widget` : join(__dirname, '../renderer/index.html') + '#/widget';
  if (process.env['ELECTRON_RENDERER_URL']) widgetWindow.loadURL(url);
  else widgetWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/widget' });
  widgetWindow.on('ready-to-show', () => widgetWindow!.showInactive());
}

function createWindow(): void {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const windowWidth = 420;

  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: height,
    x: width - windowWidth,
    y: 0,
    alwaysOnTop: true,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(async () => {

  // IPC Handlers must be registered synchronously before any await
  ipcMain.on('widget:click-snap', () => {
    widgetWindow?.hide();
    if (mainWindow && targetSnap) {
      mainWindow!.setBounds({ x: targetSnap.x, y: targetSnap.y, width: 420, height: targetSnap.height });
      mainWindow!.show();
      mainWindow!.webContents.send('hwp:snap-activated');
    }
  });

  ipcMain.handle('worker:job', async (event, action, type, data) => {
    if (action === 'simulate_agent_chat') {
      const agent = new AgentSessionService();
      return await agent.handleMockChat(data.message, data.cvd);
    }
    return PythonWorker.getInstance().registerWorkerJob(action, type, data);
  });

  ipcMain.handle('config:load', () => store.get('docsOneqConfig', { mode: 'B2C', apiKey: '', token: '' }));
  ipcMain.handle('config:save', (event, newConfig) => store.set('docsOneqConfig', newConfig));

  ipcMain.handle('dialog:openFile', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: '한글 문서', extensions: ['hwp', 'hwpx'] }]
    });
    if (canceled) return null;
    return filePaths[0];
  });

  ipcMain.handle('dialog:spawnDocument', async (event, filePath) => {
    const exePath = getHwpExePath();
    if (!exePath) return { status: 'error', message: '한글(HWP) 설치 경로를 찾을 수 없습니다.' };

    const args = filePath ? [filePath] : [];
    try {
      const child = spawn(exePath, args, { detached: true, stdio: 'ignore' });
      child.unref(); // 백그라운드 독립 실행
      return { status: 'spawned' };
    } catch (e) {
      return { status: 'error', message: String(e) };
    }
  });

  createWindow();
  console.log('[Main] Application ready. Starting background workers...');

  const exePath = getHwpExePath();
  // 삭제: RegServer는 빈 문서를 열어버리므로 레지스트리로만 방어

  try {
    const watcher = HwpWatcherController.getInstance();

    watcher.on('py:event', async (data: any) => {
      if (data && data.event === 'hwp_focused') {
        const { rect, hwnd, pid } = data;

        try {
          await PythonWorker.getInstance().registerWorkerJob('set_target_binding', 'hwp', { hwnd, pid });
        } catch (e) {
          console.error("Target binding error:", e);
        }

        let snapX = rect.right;
        const { width } = screen.getDisplayNearestPoint({ x: rect.right, y: rect.top }).workAreaSize;
        if (snapX + 420 > width) snapX = Math.max(0, rect.left - 420);

        targetSnap = { x: snapX, y: rect.top, height: rect.height };
        if (!mainWindow?.isVisible()) {
          showWidgetWindow(rect.right - 300, rect.bottom - 120);
        } else {
          mainWindow.webContents.send('hwp:snap-activated');
        }
      }
    });

    // 리스너를 안전하게 부착시킨 후 비로소 워커를 부팅시킵니다. (이벤트 유실 방지)
    await PythonWorker.getInstance().startWorker('python', 'src/python/hwp_worker.py');
    await watcher.startWatcher('python', 'src/python/hwp_window_watcher.py');

    // 앱 전역 생명주기를 관장하는 무한 폴링 엔진 가동 (포커싱 유무 관계없이 안정적인 연동 유지)
    startGlobalHeartbeatPolling();
  } catch (err) {
    console.error('Failed to start Python workers:', err);
  }



  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
