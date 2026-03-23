import sys
import json
import time
import win32com.client as win32
import threading
import win32gui
import win32con
import pythoncom
import traceback
import os

LOG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'worker_debug.log')
def write_log(msg):
    try:
        with open(LOG_FILE, 'a', encoding='utf-8') as f:
            f.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}\n")
    except:
        pass

global_hwp = None

def get_hwp(create_new=False):
    global global_hwp
    pythoncom.CoInitialize()
    
    write_log(f"> get_hwp called (create_new={create_new}), global_hwp is {'Alive' if global_hwp else 'None'}")
    if global_hwp:
        try:
            _ = global_hwp.XHwpWindows.Count
            return global_hwp
        except Exception as e:
            write_log(f"  - global_hwp died: {str(e)}")
            global_hwp = None
            
    try:
        global_hwp = win32.GetActiveObject("HWPFrame.HwpObject")
        write_log(f"  - GetActiveObject SUCCESS!")
        return global_hwp
    except Exception as e:
        write_log(f"  - GetActiveObject FAIL: {type(e)} {e}")
        
        # 3. 빈 문서가 열려버리는 것을 막기 위해, 한글 창이 '실제로' 켜져있는지 OS 레벨에서 1차 검증
        hwnd = win32gui.FindWindow("HwpFrame", None)
        
        # 사용자가 새 문서 열기를 눌렀거나(create_new) 이미 껍데기 한글 창이 감지된(hwnd) 경우에만 Dispatch로 침투
        if create_new or hwnd:
            try:
                write_log(f"  - HwpFrame Detected (hwnd={hwnd}). Trying Dispatch to Hook...")
                global_hwp = win32.Dispatch("HWPFrame.HwpObject")
                # 창이 숨겨지지 않도록 보장
                global_hwp.XHwpWindows.Item(0).Visible = True
                write_log(f"  - Dispatch SUCCESS!")
                return global_hwp
            except Exception as d_e:
                write_log(f"  - Dispatch FAIL: {type(d_e)} {d_e}")
        return None

def move_to_block(hwp, block_str):
    try:
        # block_001 -> 1
        num = int(str(block_str).split('_')[1]) if '_' in str(block_str) else int(block_str)
        hwp.HAction.Run("MoveDocBegin")
        for _ in range(num - 1):
            hwp.HAction.Run("MoveNextPara")
        return True
    except:
        return False

def op_apply_para_style(hwp, req):
    # 폰트 사이즈
    if 'font_size' in req:
        try:
            pt = int(req['font_size'].replace('pt', '').strip())
            hwp.HAction.GetDefault("CharShape", hwp.HParameterSet.HCharShape.HSet)
            hwp.HParameterSet.HCharShape.Height = pt * 100
            hwp.HAction.Execute("CharShape", hwp.HParameterSet.HCharShape.HSet)
        except: pass

    # 정렬
    if 'align' in req:
        align_map = {"left": "ParagraphShapeAlignLeft", "center": "ParagraphShapeAlignCenter", "right": "ParagraphShapeAlignRight", "justify": "ParagraphShapeAlignJustify"}
        cmd = align_map.get(req['align'].lower())
        if cmd:
            hwp.HAction.Run(cmd)
            
    # 폰트 패밀리
    if 'font_family' in req:
        hwp.HAction.GetDefault("CharShape", hwp.HParameterSet.HCharShape.HSet)
        hwp.HParameterSet.HCharShape.FaceNameHangul = req['font_family']
        hwp.HParameterSet.HCharShape.FaceNameLatin = req['font_family']
        hwp.HAction.Execute("CharShape", hwp.HParameterSet.HCharShape.HSet)

def op_replace_paragraph(hwp, req):
    if not move_to_block(hwp, req.get('block_id', req.get('id', 1))): return
    hwp.HAction.Run("MoveSelNextParaBegin")
    hwp.HAction.GetDefault("InsertText", hwp.HParameterSet.HInsertText.HSet)
    hwp.HParameterSet.HInsertText.Text = req.get('new_text', '')
    hwp.HAction.Execute("InsertText", hwp.HParameterSet.HInsertText.HSet)
    
    # Selection 해제 후 스타일 적용을 위해 다시 해당 문단으로 이동
    hwp.HAction.Run("MovePrevParaBegin")
    op_apply_para_style(hwp, req)

def op_delete_paragraph(hwp, req):
    if not move_to_block(hwp, req.get('block_id', req.get('id', 1))): return
    hwp.HAction.Run("MoveSelNextParaBegin")
    hwp.HAction.Run("Delete")

def op_append_paragraph(hwp, req):
    if not move_to_block(hwp, req.get('block_id', req.get('id', 1))): return
    hwp.HAction.Run("MoveNextPara")
    hwp.HAction.Run("BreakPara")
    hwp.HAction.Run("MovePrevParaBegin")
    
    hwp.HAction.GetDefault("InsertText", hwp.HParameterSet.HInsertText.HSet)
    hwp.HParameterSet.HInsertText.Text = req.get('new_text', '')
    hwp.HAction.Execute("InsertText", hwp.HParameterSet.HInsertText.HSet)

def op_create_table(hwp, req):
    block_val = req.get('block_id', req.get('id'))
    if block_val:
        if not move_to_block(hwp, block_val): return
        hwp.HAction.Run("MoveNextPara")
        hwp.HAction.Run("BreakPara")
    
    rows = req.get('row_text', [])
    if not rows: return
    
    row_count = len(rows)
    col_count = len(rows[0].split('|')) if rows else 1
    
    hwp.HAction.GetDefault("TableCreate", hwp.HParameterSet.HTableCreation.HSet)
    hwp.HParameterSet.HTableCreation.Rows = row_count
    hwp.HParameterSet.HTableCreation.Cols = col_count
    hwp.HAction.Execute("TableCreate", hwp.HParameterSet.HTableCreation.HSet)
    
    # Fill cells
    for r_idx, row_str in enumerate(rows):
        cols = row_str.split('|')
        for c_idx, cell_text in enumerate(cols):
            hwp.HAction.GetDefault("InsertText", hwp.HParameterSet.HInsertText.HSet)
            hwp.HParameterSet.HInsertText.Text = cell_text.strip()
            hwp.HAction.Execute("InsertText", hwp.HParameterSet.HInsertText.HSet)
            hwp.HAction.Run("TableRightCell")
    
    hwp.HAction.Run("CloseEx") # 표 밖으로 빠져나오기

def op_insert_footnote(hwp, req):
    if not move_to_block(hwp, req.get('block_id', req.get('id', 1))): return
    anchor = req.get('footnote_anchor_text', '')
    if anchor:
        hwp.HAction.GetDefault("RepeatFind", hwp.HParameterSet.HFindReplace.HSet)
        hwp.HParameterSet.HFindReplace.FindString = anchor
        hwp.HParameterSet.HFindReplace.Direction = hwp.FindDir("Forward")
        hwp.HAction.Execute("RepeatFind", hwp.HParameterSet.HFindReplace.HSet)
    
    hwp.HAction.Run("InsertFootnote")
    hwp.HAction.GetDefault("InsertText", hwp.HParameterSet.HInsertText.HSet)
    hwp.HParameterSet.HInsertText.Text = req.get('footnote_text', '')
    hwp.HAction.Execute("InsertText", hwp.HParameterSet.HInsertText.HSet)
    hwp.HAction.Run("CloseEx") # 각주 밖으로

def op_find_and_replace_all(hwp, req):
    old = req.get('old_text', '')
    new = req.get('new_text', '')
    if not old: return
    
    hwp.HAction.GetDefault("AllReplace", hwp.HParameterSet.HFindReplace.HSet)
    hwp.HParameterSet.HFindReplace.FindString = old
    hwp.HParameterSet.HFindReplace.ReplaceString = new
    hwp.HParameterSet.HFindReplace.Direction = hwp.FindDir("AllDoc")
    hwp.HAction.Execute("AllReplace", hwp.HParameterSet.HFindReplace.HSet)

def scan_document(hwp):
    try:
        hwp.HAction.Run("MoveDocBegin")
        for _ in range(2):
            time.sleep(0.4)
            hwp.HAction.Run("MovePageDown")
        time.sleep(0.4)
        hwp.HAction.Run("MoveDocBegin")
        return True
    except:
        return False

def main():
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            req = json.loads(line.strip())
            action = req.get("action")
            write_log(f"\n[ACTION] {action} (ID: {req.get('id', 'N/A')})")
            # Target Binding은 아직 hwp 객체가 로딩되기 직전(껍데기 창만 떴을 때) 발생하므로 hwp 검사 위로 분리
            if action == "set_target_binding":
                print(json.dumps({"id": req.get("id"), "kind": "response", "ok": True, "result": {"status": "bound", "hwnd": req.get("hwnd"), "pid": req.get("pid")}}), flush=True)
                continue

            needs_new = action in ["create_new_document"]
            hwp = get_hwp(create_new=needs_new)
            if not hwp and action != "open_document":
                write_log(f"  - hwp is None! returning error.")
                print(json.dumps({"id": req.get("id"), "kind": "response", "ok": False, "errorMessage": "한글 프로그램 연동 실패"}), flush=True)
                continue

            result = "ack"
            
            if action == "replace_paragraph":
                op_replace_paragraph(hwp, req)
                result = "replaced"
            elif action == "delete_paragraph":
                op_delete_paragraph(hwp, req)
                result = "deleted"
            elif action == "append_paragraph":
                op_append_paragraph(hwp, req)
                result = "appended"
            elif action == "apply_para_style":
                op_apply_para_style(hwp, req)
                result = "styled"
            elif action == "create_table":
                op_create_table(hwp, req)
                result = "table created"
            elif action == "insert_footnote":
                op_insert_footnote(hwp, req)
                result = "footnote attached"
            elif action == "find_and_replace_all":
                op_find_and_replace_all(hwp, req)
                result = "replaced all"
            elif action == "scan_document":
                scan_document(hwp)
                result = "scan completed"
            elif action == "undo_edit":
                hwp.HAction.Run("Undo")
                result = "undo completed"
            elif action == "set_target_binding":
                result = {"status": "bound", "hwnd": req.get("hwnd"), "pid": req.get("pid")}
            elif action == "create_new_document":
                # get_hwp(True) already dispatched standard HWP and cached it to global_hwp.
                # We just need to make sure we don't recreate it unnecessarily.
                # Just make sure the HWP window is visible.
                global_hwp.XHwpWindows.Item(0).Visible = True
                result = {"status": "connected", "doc_name": "새 문서 (저장 전)"}
            elif action == "open_document":
                path = req.get("path")
                write_log(f"  - open_document path: {path}")
                # If GetActiveObject failed, we must force Dispatch. If it succeeded, we can just use the existing one.
                open_hwp = get_hwp(create_new=True) # Always ensure we have one.
                try:
                    open_hwp.Open(path, "HWP", "forceopen:true")
                    open_hwp.XHwpWindows.Item(0).Visible = True
                    result = {"status": "connected", "doc_name": path}
                except Exception as e:
                    print(json.dumps({"id": req.get("id"), "kind": "response", "ok": False, "errorMessage": f"문서 열기 실패: {str(e)}"}), flush=True)
                    continue
            elif action == "check_connection":
                doc_name = "새 문서 (저장 전)"
                try:
                    if hwp.XHwpDocuments.Count > 0:
                        path = hwp.XHwpDocuments.Active_XHwpDocument.FullName
                        doc_name = path if path else "새 문서"
                except: pass
                result = {"status": "connected", "doc_name": doc_name}
            
            write_log(f"  - SUCCESS: {result}")
            print(json.dumps({"id": req.get("id"), "kind": "response", "ok": True, "result": result}), flush=True)
        except Exception as e:
            write_log(f"  - LOOP EXCEPTION: {traceback.format_exc()}")
            print(json.dumps({"id": req.get("id", "unknown"), "kind": "response", "ok": False, "errorMessage": str(e)}), flush=True)

if __name__ == '__main__':
    main()
