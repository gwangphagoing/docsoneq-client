import win32com.client as win32
import threading
import win32gui
import win32con
import time
import pythoncom
import os

def click_dialog():
    pythoncom.CoInitialize() # 필수!!
    print("Clicker started")
    for _ in range(100):
        time.sleep(0.1)
        hwnd = win32gui.FindWindow("#32770", "한글")
        if hwnd:
            print(f"Found dialog hwnd: {hwnd}")
            try:
                def enum_cb(child, ctx):
                    text = win32gui.GetWindowText(child)
                    print("Child found: '" + text + "'")
                    if "허용" in text or "Y" in text or "A" in text:
                        ctx.append(child)
                    return True
                btns = []
                win32gui.EnumChildWindows(hwnd, enum_cb, btns)
                
                if btns:
                    print(f"Targeting button: {btns[0]}")
                    win32gui.SendMessage(btns[0], win32con.BM_CLICK, 0, 0)
                else:
                    print("No explicit button found.")
                win32gui.SetForegroundWindow(hwnd)
                time.sleep(0.1)
                shell = win32.Dispatch("WScript.Shell")
                shell.SendKeys("y")
                time.sleep(0.1)
                # just in case, try enter
                shell.SendKeys("{ENTER}")
                print("Keys sent.")
                break
            except Exception as e:
                print("Click error:", e)
    print("Clicker finished")
    pythoncom.CoUninitialize()

path = r"C:\Users\user\Downloads\(07시45분) [붙임1] (양식) 2026년 SW융합 서비스 실증 지원사업 사업계획서.hwp"
if not os.path.exists(path):
    path = os.path.abspath("test_document_v2.hwp")
    open(path, "w").write("")

t = threading.Thread(target=click_dialog)
t.start()

hwp = win32.Dispatch("HWPFrame.HwpObject")
hwp.XHwpWindows.Item(0).Visible = True
print("Opening document via COM to trigger popup...")
try:
    hwp.Open(path, "HWP", "forceopen:true")
    print("Document opened successfully!")
except Exception as e:
    print("Open error:", e)

time.sleep(1.0)
hwp.Quit()
print("Done.")
