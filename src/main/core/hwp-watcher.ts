import { PythonProcessController } from './python-process-controller';

export class HwpWatcherService {
  private static instance: HwpWatcherService;
  public pid: number | null = null;
  public focusedHwnd: number | null = null;
  
  static getInstance() {
    if (!HwpWatcherService.instance) {
      HwpWatcherService.instance = new HwpWatcherService();
    }
    return HwpWatcherService.instance;
  }

  handleEvent(evt: any) {
    if (evt.event === 'hwp_focused') {
      this.focusedHwnd = evt.hwnd;
      this.pid = evt.pid;
      // UI 연결 처리는 main/index.ts의 startDocumentPolling에서 훨씬 상세하게(이름 포함) 
      // 브로드캐스트하므로, 이 클래스에서는 굳이 중복으로 쏘지 않거나 보완제로 작동합니다.
    } else if (evt.event === 'hwp_closed') {
      if (this.focusedHwnd === evt.hwnd) {
        this.focusedHwnd = null;
        this.pid = null;
      }
    }
  }
}

export class HwpWatcherController extends PythonProcessController {
  private static instance: HwpWatcherController;

  private constructor() {
    super('hwpWatcher');
    // evt 전달시 통신 코덱이 { kind: 'event', event: {event: 'hwp_focused', ...} } 포맷으로 방출
    this.on('py:event', (evt) => HwpWatcherService.getInstance().handleEvent(evt));
  }

  static getInstance() {
    if (!HwpWatcherController.instance) {
      HwpWatcherController.instance = new HwpWatcherController();
    }
    return HwpWatcherController.instance;
  }

  async startWatcher(pythonPath: string, scriptPath: string) {
    // HwpWatcher는 이벤트 송신 전용 모듈이므로 process controller로 똑같이 구동 유지
    await super.startWorker(pythonPath, scriptPath);
  }
}
