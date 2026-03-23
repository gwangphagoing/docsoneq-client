import { useState, useEffect } from 'react';
import { MessageSquare, Settings, HelpCircle, PenTool, LayoutTemplate, Plus, FileText, Globe, PanelRightClose, Info, PanelRightOpen, Check, FilePlus, FolderOpen } from 'lucide-react';
import { ChatBubble } from './components/ChatBubble';

export default function App() {
  const [activeTab, setActiveTab] = useState('chat');
  const [docInfo, setDocInfo] = useState<any>(null);
  const [inputVal, setInputVal] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isWidgetMode, setIsWidgetMode] = useState(false);
  
  // Settings Modal State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [appMode, setAppMode] = useState('B2C');
  const [tokenInput, setTokenInput] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');

  useEffect(() => {
    if (window.location.hash.includes('/widget')) setIsWidgetMode(true);
    if ((window as any).electronAPI) {
      if ((window as any).electronAPI.onSnapActivated) {
        (window as any).electronAPI.onSnapActivated(() => handleConnect());
      }
      if ((window as any).electronAPI.onDisconnected) {
        (window as any).electronAPI.onDisconnected(() => setDocInfo(null));
      }
    }
  }, []);

  useEffect(() => {
    if (isSettingsOpen && (window as any).electronAPI && (window as any).electronAPI.loadConfig) {
      (window as any).electronAPI.loadConfig().then((cfg: any) => {
        setAppMode(cfg.mode || 'B2C');
        setTokenInput(cfg.token || '');
        setApiKeyInput(cfg.apiKey || '');
      });
    }
  }, [isSettingsOpen]);
  
  const handleSaveSettings = async () => {
    if ((window as any).electronAPI && (window as any).electronAPI.saveConfig) {
      await (window as any).electronAPI.saveConfig({ mode: appMode, token: tokenInput, apiKey: apiKeyInput });
      alert("전역 네트워크 설정이 성공적으로 저장되었습니다.");
      setIsSettingsOpen(false);
    }
  };

  const handleCreateNewDoc = async () => {
    if (isProcessing) return;
    try {
      setIsProcessing(true);
      const res = await (window as any).electronAPI.sendWorkerJob('create_new_document', 'hwp', {});
      if (res && res.status === 'error') {
        alert("새 문서 열기 실패: " + res.message);
      }
    } catch (e) {
      alert("통신 에러: " + e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenDoc = async () => {
    if (isProcessing) return;
    try {
      setIsProcessing(true);
      const filePath = await (window as any).electronAPI.showOpenDialog();
      if (!filePath) {
        setIsProcessing(false);
        return;
      }
      const res = await (window as any).electronAPI.sendWorkerJob('open_document', 'hwp', { path: filePath });
      if (res && res.status === 'error') {
        alert("문서 열기 실패: " + res.message);
      }
    } catch (e) {
      alert("통신 에러: " + e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConnect = async () => {
    try {
      if ((window as any).electronAPI) {
        setIsProcessing(true);
        const res = await (window as any).electronAPI.sendWorkerJob('check_connection', 'hwp', {});
        if (res && res.status === 'connected') {
          const fileName = res.doc_name.replace(/^.*[\\\/]/, '');
          setDocInfo({ hwnd: res.doc_name, name: fileName });
        }
      } else {
        setDocInfo({ hwnd: '웹 모의 환경', name: '테스트문서.hwp' });
      }
    } catch (e) {
      alert('문서 연동 통신 에러: ' + e);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleNotImplemented = (feature: string) => {
    alert(`[${feature}] 기능은 현재 준비 중입니다.`);
  };

  useEffect(() => {
    if ((window as any).electronAPI) {
      (window as any).electronAPI.onDocumentInfo((info: any) => {
        setDocInfo(info);
      });
    }
  }, []);

  const handleSend = async () => {
    if (!inputVal.trim() || isProcessing) return;
    if (!docInfo) {
      alert("Docs ONEQ 연동 버튼을 눌러 한글 문서를 먼저 띄우거나 활성화해주세요.");
      return;
    }

    const newMsg = { id: Date.now(), type: 'user', content: inputVal };
    setMessages(prev => [...prev, newMsg]);
    setInputVal('');
    setIsProcessing(true);

    const agentMsgId = Date.now() + 1;
    setMessages(prev => [...prev, { id: agentMsgId, type: 'agent', status: 'scanning' }]);

    try {
      if ((window as any).electronAPI) {
        await (window as any).electronAPI.sendWorkerJob('scan_document', 'hwp', {});
        setMessages(prev => prev.map(m => m.id === agentMsgId ? { ...m, status: 'thinking' } : m));
        await new Promise(r => setTimeout(r, 1500));

        const agentOps = await (window as any).electronAPI.sendWorkerJob('simulate_agent_chat', 'agent', { message: newMsg.content });

        let thoughtLog = "";
        let finalContent = "";
        if (agentOps && Array.isArray(agentOps)) {
          for (const op of agentOps) {
            if (op.op === 'thinking') thoughtLog = op.content;
            if (op.op === 'message') finalContent = op.content;
          }
        }

        setMessages(prev => prev.map(m => m.id === agentMsgId ? {
          ...m,
          status: 'done',
          thinkTime: 3,
          thoughtLog: thoughtLog || 'THINK 분석 루틴 파싱 실패',
          content: finalContent || "✅ 성공적으로 마쳤습니다."
        } : m));
      }
    } catch (e) {
      setMessages(prev => prev.map(m => m.id === agentMsgId ? { ...m, status: 'done', content: "통신 오류 발생: " + String(e) } : m));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAccept = (id: number) => {
    setMessages(prev => prev.map(m => m.id === id ? {
      ...m,
      status: 'accepted',
      content: m.content + "\n\n(✅ 사용자가 AI 편집을 최종 수락했습니다.)"
    } : m));
  };

  const handleReject = async (id: number) => {
    try {
      if ((window as any).electronAPI) {
        await (window as any).electronAPI.sendWorkerJob('undo_edit', 'hwp', {});
      }
      setMessages(prev => prev.map(m => m.id === id ? {
        ...m,
        status: 'rejected',
        content: m.content + "\n\n(⚠️ 거절 버튼 클릭됨: HWP에서 수정 내용이 Undo 복구되었습니다.)"
      } : m));
    } catch (e) {
      alert("HWP 반영 취소(Undo) 실패: " + e);
    }
  };

  if (isWidgetMode) {
    return (
      <div className="w-full h-full bg-[#1B2559] rounded-2xl shadow-2xl border border-[#2b3569] flex flex-col justify-center items-center p-4 cursor-pointer select-none transition-transform hover:scale-[1.02]"
        onClick={() => {
          const api = (window as any).electronAPI;
          if (api && api.sendWidgetSnap) api.sendWidgetSnap();
        }}>
        <div className="flex items-center space-x-2 text-white font-bold mb-3 w-full justify-center">
          <FileText size={18} className="text-blue-300" /><span className="text-[14px]">한글 문서 감지됨</span>
        </div>
        <button className="w-full bg-white text-[#1B2559] font-bold py-2.5 rounded-xl text-[13px] transition shadow-md pointer-events-none">
          Docs ONEQ 연동하기
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-[#F4F7FE] border-l border-gray-200 font-sans">
      <div className="flex flex-col flex-1 relative min-w-0">

        {/* Top Header - Glassmorphism & Segmented Control */}
        <header className="flex items-center justify-between p-4 bg-[#F4F7FE]/80 backdrop-blur-md sticky top-0 z-10 w-full">
          <div className="flex space-x-1 bg-gray-200/60 p-1.5 rounded-[14px] relative z-10">
            <button
              className={`px-5 py-1.5 rounded-[10px] text-[13px] font-bold transition-all duration-200 ${editMode === false ? 'bg-white text-[#1B2559] shadow-sm' : 'text-gray-500 hover:text-[#1B2559]'}`}
              onClick={() => setEditMode(false)}
            >
              채팅 모드
            </button>
            <button
              className={`px-5 py-1.5 rounded-[10px] text-[13px] font-bold transition-all duration-200 ${editMode === true ? 'bg-white text-[#1B2559] shadow-sm' : 'text-gray-500 hover:text-[#1B2559]'}`}
              onClick={() => setEditMode(true)}
            >
              편집 모드
            </button>
          </div>

          <div className="flex justify-center flex-1 absolute left-0 right-0 pointer-events-none w-full">
            {docInfo && (
              <div className="pointer-events-auto bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)] border border-gray-100 px-5 py-2 rounded-full flex items-center space-x-2 text-[13px] font-extrabold text-[#1B2559]">
                <FileText size={15} className="text-[#1B2559]" />
                <span className="max-w-[150px] truncate">{docInfo.name !== '새 문서' ? docInfo.name : '새 문서'} 연결됨</span>
              </div>
            )}
          </div>

          <div className="flex items-center space-x-3 text-gray-500 z-10">
            <button onClick={() => handleNotImplemented('작업 메뉴')} className="hover:text-[#1B2559] transition"><PenTool size={18} /></button>
            <button onClick={() => handleNotImplemented('도움말')} className="hover:text-[#1B2559] transition"><HelpCircle size={18} /></button>
            <button onClick={() => setIsSettingsOpen(true)} className="hover:text-[#1B2559] transition"><Settings size={18} /></button>
            {!sidebarOpen && (
              <button onClick={() => setSidebarOpen(true)} className="hover:text-[#1B2559] text-blue-500 ml-2 border-l border-gray-200 pl-3"><PanelRightOpen size={18} /></button>
            )}
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto bg-transparent px-4 relative">
          {activeTab === 'chat' ? (
            <div className="flex flex-col w-full pb-36 space-y-4">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-[340px] opacity-80">
                  <div className="text-[28px] font-black tracking-tight text-[#1B2559] flex items-center space-x-3 mb-6">
                    <LayoutTemplate size={32} />
                    <span>Docs ONEQ</span>
                  </div>
                  <button onClick={() => handleNotImplemented('작동 방식 보기')} className="border border-gray-200/80 bg-white/50 backdrop-blur-sm rounded-xl px-5 py-3 hover:bg-white transition flex items-center space-x-2 text-sm text-gray-600 font-medium shadow-sm mb-6">
                    <HelpCircle size={16} /> <span>Docs ONEQ 어떻게 사용하나요?</span>
                  </button>

                  <div className="flex w-full max-w-[400px] space-x-3 mt-2">
                    <button onClick={handleCreateNewDoc} className="flex-1 bg-white border border-gray-200 text-[#1B2559] rounded-[20px] px-4 py-5 hover:shadow-md transition flex flex-col items-center space-y-3 group cursor-pointer">
                      <div className="bg-[#F4F7FE] p-3.5 rounded-full group-hover:bg-blue-50 transition"><FilePlus size={24} className="text-blue-600" /></div>
                      <span className="font-bold text-[13px]">새 빈 문서 열기</span>
                    </button>
                    <button onClick={handleOpenDoc} className="flex-1 bg-white border border-gray-200 text-[#1B2559] rounded-[20px] px-4 py-5 hover:shadow-md transition flex flex-col items-center space-y-3 group cursor-pointer">
                      <div className="bg-[#F4F7FE] p-3.5 rounded-full group-hover:bg-blue-50 transition"><FolderOpen size={24} className="text-blue-600" /></div>
                      <span className="font-bold text-[13px]">기존 문서 불러오기</span>
                    </button>
                  </div>
                </div>
              )}
              {messages.map((m, idx) => (
                <ChatBubble
                  key={m.id || idx}
                  type={m.type}
                  status={m.status}
                  thinkTime={m.thinkTime}
                  thoughtLog={m.thoughtLog}
                  content={m.content}
                  onAccept={() => handleAccept(m.id)}
                  onReject={() => handleReject(m.id)}
                />
              ))}
            </div>
          ) : null}
        </main>

        {/* Bottom Floating Input Area */}
        {activeTab === 'chat' && (
          <footer className="p-4 bg-transparent absolute bottom-0 left-0 right-0 pointer-events-none z-20 flex flex-col items-center w-full">
            <div className="w-full max-w-[96%] pointer-events-auto flex flex-col pt-10 bg-gradient-to-t from-[#F4F7FE] via-[#F4F7FE] to-transparent">
              <div className="flex justify-between items-center mb-3 px-3">
                <div className="flex items-center space-x-1.5 text-[12px] text-gray-500 font-bold">
                  <Check size={14} className={docInfo ? 'text-green-500' : 'text-gray-400'} />
                  <span className={docInfo ? 'text-gray-700' : ''}>{docInfo ? 'HWP 연결 완료' : 'Waiting for connection...'}</span>
                </div>
              </div>

              <div className="bg-white border-2 border-gray-100/50 rounded-[28px] p-2.5 shadow-[0_8px_32px_rgba(27,37,89,0.08)] flex flex-col">
                <input
                  type="text"
                  value={inputVal}
                  onChange={e => setInputVal(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleSend(); }}
                  placeholder={editMode ? "문서의 어떤 부분을 편집해드릴까요?" : "무엇이든 물어보세요."}
                  className="w-full outline-none text-[15px] bg-transparent mb-2 px-4 py-2 text-gray-800 placeholder-gray-400 font-medium"
                  disabled={isProcessing}
                />
                <div className="flex justify-between items-center px-2">
                  <div className="flex space-x-1 items-center">
                    <button onClick={() => handleNotImplemented('첨부파일 추가')} className="p-2 text-gray-400 hover:text-[#1B2559] hover:bg-gray-50 rounded-full transition"><Plus size={20} /></button>
                    <button onClick={() => handleNotImplemented('웹 검색')} className="p-2 text-gray-400 hover:text-[#1B2559] hover:bg-gray-50 rounded-full transition"><Globe size={18} /></button>
                  </div>
                  <button
                    onClick={handleSend}
                    disabled={isProcessing || !inputVal.trim()}
                    className={`px-6 py-2.5 rounded-full text-[14px] font-bold transition-all shadow-sm ${isProcessing || !inputVal.trim() ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-[#1B2559] text-white hover:bg-[#11183c] hover:shadow-md'}`}>
                    보내기 ↑
                  </button>
                </div>
              </div>
            </div>
          </footer>
        )}
      </div>

      {/* Right Sidebar */}
      {sidebarOpen && (
        <div className="w-64 border-l border-gray-200 bg-white flex flex-col pt-1 hidden md:flex z-30 shadow-[-4px_0_24px_rgba(0,0,0,0.02)]">
          <div className="p-4 flex justify-between items-center">
            <button className="flex items-center space-x-1 text-white bg-[#1B2559] px-4 py-2 rounded-[12px] text-[13px] font-bold hover:bg-[#11183c] transition shadow-sm">
              <Plus size={16} /> <span>New Chat</span>
            </button>
            <button onClick={() => setSidebarOpen(false)} className="p-2 text-gray-400 hover:text-[#1B2559] hover:bg-gray-50 rounded-lg transition"><PanelRightClose size={18} /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="space-y-1.5 border-b border-gray-100 pb-4">
              <button onClick={() => handleNotImplemented('문의하기')} className="flex items-center space-x-3 text-[14px] text-gray-600 w-full p-2.5 hover:bg-[#F4F7FE] hover:text-[#1B2559] rounded-xl transition font-medium">
                <Info size={18} className="opacity-70" /><span>문의하기</span>
              </button>
              <button onClick={() => handleNotImplemented('도움말')} className="flex items-center space-x-3 text-[14px] text-gray-600 w-full p-2.5 hover:bg-[#F4F7FE] hover:text-[#1B2559] rounded-xl transition font-medium">
                <HelpCircle size={18} className="opacity-70" /><span>도움말</span>
              </button>
              <button onClick={() => setIsSettingsOpen(true)} className="flex items-center space-x-3 text-[14px] text-gray-600 w-full p-2.5 hover:bg-[#F4F7FE] hover:text-[#1B2559] rounded-xl transition font-medium">
                <Settings size={18} className="opacity-70" /><span>설정</span>
              </button>
            </div>
            <div className="pt-2">
              <div className="text-[11px] font-extrabold text-[#1B2559] opacity-50 mb-3 px-2 tracking-wider">TODAY</div>
              <button className="w-full text-left truncate text-[13px] bg-[#F4F7FE] text-[#1B2559] p-3 rounded-xl mb-1.5 font-bold transition cursor-pointer">제목 변경</button>
              <button className="w-full text-left truncate text-[13px] hover:bg-[#F4F7FE] text-gray-600 p-3 rounded-xl mb-1.5 font-medium transition cursor-pointer">제목 임의 추가 요청</button>
              <button className="w-full text-left truncate text-[13px] hover:bg-[#F4F7FE] text-gray-600 p-3 rounded-xl mb-1.5 font-medium transition cursor-pointer">웹3 미래기술 3D기...</button>
            </div>
          </div>
        </div>
      )}

      {/* Configuration Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-[420px] p-6 shadow-[0_8px_32px_rgba(0,0,0,0.2)] transform transition-all">
            <h2 className="text-lg font-bold text-[#1B2559] mb-4 flex items-center"><Settings size={20} className="mr-2"/> 환경 설정 (Settings)</h2>
            
            <div className="mb-4">
              <label className="block text-[13px] font-bold text-gray-700 mb-2">네트워크 / 권한 모드 설정</label>
              <div className="flex bg-gray-100 p-1.5 rounded-xl">
                <button 
                  onClick={() => setAppMode('B2C')}
                  className={`flex-1 py-1.5 text-[13px] font-bold rounded-lg transition ${appMode === 'B2C' ? 'bg-white text-[#1B2559] shadow-sm' : 'text-gray-500'}`}
                >통합 서버 기반 (B2C)</button>
                <button 
                  onClick={() => setAppMode('B2B')}
                  className={`flex-1 py-1.5 text-[13px] font-bold rounded-lg transition ${appMode === 'B2B' ? 'bg-white text-[#1B2559] shadow-sm' : 'text-gray-500'}`}
                >커스텀 다이렉트 (B2B)</button>
              </div>
            </div>

            <div className="mb-6">
              {appMode === 'B2C' ? (
                <>
                  <label className="block text-[13px] font-bold text-gray-700 mb-2">Docs ONEQ Access Token (JWT)</label>
                  <input 
                    type="password"
                    value={tokenInput}
                    onChange={e => setTokenInput(e.target.value)}
                    placeholder="eyJhbGciOi..."
                    className="w-full border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-[14px] focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 focus:bg-white transition"
                  />
                  <p className="text-[12px] text-gray-500 mt-2">API Key 없이 회사 게이트웨이 서버를 통해 통합 라우팅 통신합니다.</p>
                </>
              ) : (
                <>
                  <label className="block text-[13px] font-bold text-gray-700 mb-2">OpenAI / 로컬 API Key (내부망)</label>
                  <input 
                    type="password"
                    value={apiKeyInput}
                    onChange={e => setApiKeyInput(e.target.value)}
                    placeholder="sk-proj-..."
                    className="w-full border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-[14px] focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 focus:bg-white transition"
                  />
                  <p className="text-[12px] text-gray-500 mt-2">게이트웨이를 거치지 않고 내장된 시스템 프롬프트를 통해 다이렉트로 통신합니다.</p>
                </>
              )}
            </div>

            <div className="flex justify-end space-x-2">
              <button onClick={() => setIsSettingsOpen(false)} className="px-5 py-2 text-[13px] font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition">취소</button>
              <button onClick={handleSaveSettings} className="px-5 py-2 text-[13px] font-bold bg-[#1B2559] text-white hover:bg-[#11183c] rounded-xl transition shadow-md hover:shadow-lg">저장하기</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
