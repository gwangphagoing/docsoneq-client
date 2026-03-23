import win32com.client as win32
import threading
import time
import win32gui
import win32con

def auto_click_hwp_security():
    for _ in range(100):
        time.sleep(0.1)
        hwnd = win32gui.FindWindow("#32770", "한글")
        if hwnd:
            print(f"Found security dialog! HWND: {hwnd}")
            buttons = []
            def enum_child_proc(child_hwnd, ctx):
                title = win32gui.GetWindowText(child_hwnd)
                if "모두 허용" in title or "접근 허용" in title:
                    ctx.append(child_hwnd)
                return True
            win32gui.EnumChildWindows(hwnd, enum_child_proc, buttons)
            
            if buttons:
                print(f"Found allow button! {buttons[0]} Clicking...")
                time.sleep(0.1)
                win32gui.SendMessage(buttons[0], win32con.BM_CLICK, 0, 0)
                win32gui.SendMessage(buttons[0], win32con.BM_CLICK, 0, 0)
                print("Clicked.")
                break
            else:
                print("Button not found via EnumChildWindows. Attempting Enter/Alt+N.")
                import ctypes
                win32gui.SetForegroundWindow(hwnd)
                shell = win32.Dispatch("WScript.Shell")
                time.sleep(0.1)
                shell.SendKeys("n")
                break

# test multiple files or just a dummy string
path = r"C:\Users\user\Downloads\(07시45분) [붙임1] (양식) 2026년 SW융합 서비스 실증 지원사업 사업계획서.hwp"
import os
if not os.path.exists(path):
    # create a dummy hwp or try to use an existing one
    path = os.path.abspath("test_document.hwp")
    print("Using dummy path:", path)
    if not os.path.exists(path):
        open(path, "w").write("") # invalid hwp but might trigger popup
        
# Start clicker thread
t = threading.Thread(target=auto_click_hwp_security)
t.start()

print("Starting COM dispatch...")
hwp = win32.Dispatch("HWPFrame.HwpObject")
hwp.XHwpWindows.Item(0).Visible = True

try:
    print(f"Calling hwp.Open({path})")
    hwp.Open(path, "HWP", "forceopen:true")
    print("Successfully opened!")
except Exception as e:
    print(f"Error opening: {e}")
finally:
    hwp.Quit()
