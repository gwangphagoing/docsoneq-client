import { ChildProcess, spawn } from 'child_process';
import { EventEmitter } from 'events';
import readline from 'readline';

export interface SpawnConfig {
  pythonPath: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  cwd: string;
}

export class PythonProcessController extends EventEmitter {
  protected childProcess?: ChildProcess;
  protected pendingRequests = new Map<string, {
    resolve: (val: any) => void;
    reject: (err: Error) => void;
    timer?: NodeJS.Timeout;
  }>();
  public isReady = false;
  
  public name: string;
  constructor(name: string) {
    super();
    this.name = name;
  }

  async start(config: SpawnConfig) {
    this.childProcess = spawn(config.pythonPath, config.args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: config.env,
      cwd: config.cwd,
      windowsHide: true
    });

    if (this.childProcess.stdout) {
      const rl = readline.createInterface({ input: this.childProcess.stdout });
      rl.on('line', (line) => this.onStdoutLine(line));
    }
    if (this.childProcess.stderr) {
      const rl = readline.createInterface({ input: this.childProcess.stderr });
      rl.on('line', (line) => this.onStderrLine(line));
    }

    this.childProcess.on('exit', () => {
      this.isReady = false;
      this.emit('exit');
    });
    
    this.isReady = true;
  }

  async request(reqData: any, timeoutMs = 35000): Promise<any> {
    if (!this.childProcess || !this.childProcess.stdin) {
      throw new Error(`${this.name} is not running`);
    }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const line = JSON.stringify({ ...reqData, id });
    
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`${this.name} request timeout`));
      }, timeoutMs);
      
      this.pendingRequests.set(id, { resolve, reject, timer });
      this.childProcess!.stdin!.write(line + '\n');
    });
  }

  protected onStdoutLine(line: string) {
    try {
      const parsed = JSON.parse(line);
      if (parsed.kind === 'event') {
        this.emit('py:event', parsed);
        return;
      }
      const p = this.pendingRequests.get(parsed.id);
      if (p) {
        this.pendingRequests.delete(parsed.id);
        clearTimeout(p.timer);
        if (parsed.ok) p.resolve(parsed.result);
        else p.reject(new Error(parsed.errorMessage));
      }
    } catch(e) {}
  }

  protected onStderrLine(line: string) {
    console.error(`[PYTHON-${this.name}]`, line);
  }

  async stop() {
    if (this.childProcess) {
      this.childProcess.kill();
      this.childProcess = undefined;
    }
    this.isReady = false;
  }
}
