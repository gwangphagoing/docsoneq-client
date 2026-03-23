import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const PROCESS_NOT_FOUND_KEYWORDS = [
  "not found",
  "찾을 수 없습니다",
  "not running",
  "no running instance"
];

function isProcessNotFound(text: string) {
  const textLower = text.toLowerCase();
  return PROCESS_NOT_FOUND_KEYWORDS.some((keyword) => textLower.includes(keyword));
}

export async function killProcessTree(pid: number): Promise<boolean> {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  
  if (process.platform !== 'win32') {
    try {
      process.kill(pid);
      return true;
    } catch (e: any) {
      if (e.code === "EPERM" || e.code === "EACCES") return true;
      return false;
    }
  }

  try {
    const command = `chcp 65001 >nul && taskkill /PID ${pid} /T /F`;
    await execAsync(command, { windowsHide: true, encoding: "utf8" });
    return true;
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    const errorStderr = error.stderr || "";
    const combinedError = `${errorMessage} ${errorStderr}`.toLowerCase();
    
    if (isProcessNotFound(combinedError)) return true;
    
    // Fallback
    try {
      process.kill(pid);
      return true;
    } catch (fallbackError: any) {
      if (fallbackError?.code === "ESRCH" || fallbackError?.message?.includes("ESRCH")) return true;
      return false;
    }
  }
}

export async function killProcessesByName(processName: string): Promise<boolean> {
  if (!processName || processName.trim().length === 0) return false;
  if (process.platform !== 'win32') return false;

  const normalizedName = processName.endsWith(".exe") ? processName : `${processName}.exe`;
  
  try {
    const command = `chcp 65001 >nul && taskkill /IM "${normalizedName}" /T /F`;
    await execAsync(command, { windowsHide: true, encoding: "utf8" });
    return true;
  } catch (error: any) {
    const errorMessage = error.message || String(error);
    const errorStderr = error.stderr || "";
    const combinedError = `${errorMessage} ${errorStderr}`.toLowerCase();
    
    if (isProcessNotFound(combinedError)) return true;

    // Fallback via tasklist
    try {
      const listCommand = `tasklist /FI "IMAGENAME eq ${normalizedName}" /FO CSV /NH`;
      const { stdout } = await execAsync(listCommand, { windowsHide: true, encoding: "utf8" });
      const pids = stdout.trim().split("\n")
        .filter(line => line.trim().length > 0 && !line.includes("INFO:"))
        .map(line => {
           const match = line.match(/"([^"]+)","(\d+)"/);
           return match?.[2];
        })
        .filter(pidStr => !!pidStr)
        .map(pidStr => parseInt(pidStr!, 10))
        .filter(pid => !Number.isNaN(pid) && pid > 0);
        
      if (pids.length === 0) return true;
      const results = await Promise.all(pids.map(pid => killProcessTree(pid)));
      return results.filter(Boolean).length > 0;
    } catch (fallbackError) {
      return false;
    }
  }
}
