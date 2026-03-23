import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as readline from 'readline';
import { EventEmitter } from 'events';
import { HwpWorkerJsonlCodec } from './hwp-codec';
import { killProcessTree } from './process-killer';

export class PythonProcessController extends EventEmitter {
  private childProcess?: ChildProcess;
  private ready = false;
  public isReady() { return this.ready; }
  private shuttingDown = false;
  private isRestarting = false;
  private consecutiveRestarts = 0;
  private restartDelayMs = 1000;
  private pendingRequests = new Map<string, { resolve: Function, reject: Function, timer: NodeJS.Timeout }>();
  private codec = new HwpWorkerJsonlCodec();
  private executable: string = '';
  private scriptPath: string = '';
  public name: string;

  constructor(name: string) {
    super();
    this.name = name;
  }

  async startWorker(executable: string, scriptPath: string) {
    this.executable = executable;
    this.scriptPath = scriptPath;
    if (this.childProcess) return;
    if (this.shuttingDown) this.shuttingDown = false;

    try {
      const fullPath = path.isAbsolute(scriptPath) ? scriptPath : path.join(process.cwd(), scriptPath);
      console.log(`[${this.name}] Spawning: ${executable} ${fullPath}`);

      this.childProcess = spawn(executable, [fullPath], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1', PYTHONUTF8: '1' }
      });

      this.setupHandlers();
      
      await new Promise(r => setTimeout(r, 1000));
      this.ready = true;
      this.consecutiveRestarts = 0;
      this.restartDelayMs = 2000;
      
    } catch (err) {
      console.error(`❌ [${this.name}] start failed:`, err);
      this.handleProcessExit(-1, null);
    }
  }

  private setupHandlers() {
    if (!this.childProcess) return;

    if (this.childProcess.stdout) {
      const outRl = readline.createInterface({ input: this.childProcess.stdout });
      outRl.on('line', (line) => this.onStdoutLine(line));
    }

    if (this.childProcess.stderr) {
      const errRl = readline.createInterface({ input: this.childProcess.stderr });
      errRl.on('line', (line) => console.log(`[${this.name} STDERR]: ${line}`));
    }

    this.childProcess.on('exit', (code, signal) => this.handleProcessExit(code, signal));
    this.childProcess.on('error', () => this.handleProcessExit(-1, null));
  }

  private onStdoutLine(line: string) {
    const parsed = this.codec.parse(line);
    if (!parsed) return;

    if (parsed.kind === 'event') {
      this.emit('py:event', parsed.event);
      return;
    }

    const p = this.pendingRequests.get(parsed.id);
    if (!p) {
        const legacyP = this.pendingRequests.get('legacy');
        if (legacyP) {
            this.pendingRequests.delete('legacy');
            clearTimeout(legacyP.timer);
            if (parsed.ok) legacyP.resolve(parsed.result);
            else legacyP.reject(new Error(parsed.errorMessage));
        }
        return;
    }

    this.pendingRequests.delete(parsed.id);
    clearTimeout(p.timer);

    if (parsed.ok) {
      p.resolve(parsed.result);
    } else {
      p.reject(new Error(parsed.errorMessage));
    }
  }

  private async handleProcessExit(code: number | null, signal: NodeJS.Signals | null) {
    console.warn(`🐍 [${this.name}] process exited: code: ${code}, signal: ${signal}`);
    this.ready = false;
    
    for (const req of this.pendingRequests.values()) {
      try { req.reject(new Error(`Python process exited`)); } catch {}
      clearTimeout(req.timer);
    }
    this.pendingRequests.clear();
    this.childProcess = undefined;

    if (!this.shuttingDown) {
      await this.autoRestart();
    }
  }

  private async autoRestart() {
    if (this.isRestarting || this.shuttingDown) return;
    this.isRestarting = true;
    this.consecutiveRestarts++;

    if (this.consecutiveRestarts > 10) {
      console.error(`❌ [${this.name}] max restarts reached.`);
      this.isRestarting = false;
      return;
    }

    console.log(`🐍 [${this.name}] Restarting in ${this.restartDelayMs}ms (Attempt ${this.consecutiveRestarts})`);
    await new Promise((r) => setTimeout(r, this.restartDelayMs));
    this.restartDelayMs = Math.min(this.restartDelayMs * 2, 30000);
    this.isRestarting = false;
    
    await this.startWorker(this.executable, this.scriptPath);
  }

  async registerWorkerJob(action: string, type: string, data: any, timeoutMs = 15000): Promise<any> {
    if (!this.childProcess || !this.childProcess.stdin) {
      throw new Error(`[${this.name}] process is not running`);
    }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = JSON.stringify({ action, type, ...data, id, timeout_ms: timeoutMs });

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`[${this.name}] request timeout for action: ${action}`));
      }, timeoutMs);

      this.pendingRequests.set(id, { resolve, reject, timer });
      this.pendingRequests.set('legacy', { resolve, reject, timer });

      try {
        this.childProcess!.stdin!.write(`${payload}\n`);
      } catch (e) {
        reject(e);
      }
    });
  }

  async stopWorker() {
    this.shuttingDown = true;
    if (this.childProcess?.pid) {
      await killProcessTree(this.childProcess.pid);
    }
    this.childProcess = undefined;
    this.ready = false;
  }
}
