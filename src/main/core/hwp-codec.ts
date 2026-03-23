function isValidResponse(obj: any) {
  return obj.kind === "response" && typeof obj.id === "string";
}

function isValidError(obj: any) {
  return obj.kind === "error" && typeof obj.id === "string";
}

function isValidEvent(obj: any) {
  return obj.kind === "event" && typeof obj.event === "string";
}

const exceptLines = [
  "Rebuilding cache of",
  "Checking",
  "Could not add module",
  "Done.",
  "comtypes",
  "DEBUG"
];

export class HwpWorkerJsonlCodec {
  parse(line: string) {
    let obj: any;
    try {
      obj = JSON.parse(line);
    } catch {
      if (!exceptLines.some((exceptLine) => line.trim().startsWith(exceptLine))) {
        console.error("🐍 Codec parse invalid JSON:", line);
      }
      return null;
    }
    
    if (!obj || typeof obj !== "object") {
      console.error("🐍 Codec parse invalid object:", obj);
      return null;
    }
    
    if (isValidResponse(obj)) {
      return { kind: "response", id: obj.id, ok: true, result: obj.result };
    }
    if (isValidError(obj)) {
      const errorMessage = typeof obj.error === "string" ? obj.error : (typeof obj.message === "string" ? obj.message : "unknown error");
      return { kind: "response", id: obj.id, ok: false, errorMessage };
    }
    if (isValidEvent(obj)) {
      return { kind: "event", event: obj };
    }
    
    // 기존 Python 워커(docsoneq)의 표준 포맷 하위 호환성 (Fallback) 지원
    if (obj.status) {
         const generatedId = `legacy-${Date.now()}`;
         if (obj.status === "error") return { kind: "response", id: generatedId, ok: false, errorMessage: obj.error || obj.message };
         return { kind: "response", id: generatedId, ok: true, result: obj };
    }
    
    console.error("🐍 Codec parse unknown object:", obj);
    return null;
  }
}
