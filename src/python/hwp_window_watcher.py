import sys
import json
import time
import win32gui
import win32process

def is_hwp_window(hwnd):
    if not win32gui.IsWindowVisible(hwnd):
        return False
    class_name = win32gui.GetClassName(hwnd)
    # 한글 창의 고유 클래스 이름 매칭
    if class_name == "HwpFrame":
        return True
    return False

def get_hwp_windows():
    hwnds = []
    def enum_windows_proc(hwnd, lParam):
        if is_hwp_window(hwnd):
            hwnds.append(hwnd)
        return True
    win32gui.EnumWindows(enum_windows_proc, 0)
    return hwnds

def main():
    last_focused = None
    was_running = False
    try:
        while True:
            active_hwnd = win32gui.GetForegroundWindow()
            hwnds = get_hwp_windows()
            is_running = len(hwnds) > 0
            
            if is_hwp_window(active_hwnd):
                if last_focused != active_hwnd:
                    rect = win32gui.GetWindowRect(active_hwnd) # (left, top, right, bottom)
                    pid = win32process.GetWindowThreadProcessId(active_hwnd)[1]
                    title = win32gui.GetWindowText(active_hwnd)
                    
                    print(json.dumps({
                        "kind": "event",
                        "event": "hwp_focused",
                        "hwnd": active_hwnd,
                        "pid": pid,
                        "title": title,
                        "rect": {
                            "left": rect[0], 
                            "top": rect[1], 
                            "right": rect[2], 
                            "bottom": rect[3], 
                            "width": rect[2] - rect[0], 
                            "height": rect[3] - rect[1]
                        }
                    }), flush=True)
                    last_focused = active_hwnd
            else:
                last_focused = None

            if was_running and not is_running:
                print(json.dumps({
                    "kind": "event",
                    "event": "hwp_closed"
                }), flush=True)
                
            was_running = is_running
            time.sleep(0.5)
    except Exception as e:
        print(json.dumps({"error": str(e)}), flush=True)

if __name__ == '__main__':
    main()
