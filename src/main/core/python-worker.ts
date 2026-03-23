import { PythonProcessController } from './python-process-controller';

export class PythonWorker extends PythonProcessController {
  private static instance: PythonWorker;

  private constructor() {
    super('PythonWorker');
  }

  static getInstance(): PythonWorker {
    if (!PythonWorker.instance) {
      PythonWorker.instance = new PythonWorker();
    }
    return PythonWorker.instance;
  }
}
