import { Check, Loader2, X } from 'lucide-react';

interface ChatBubbleProps {
  type: 'user' | 'agent';
  content?: string;
  status?: 'scanning' | 'thinking' | 'editing' | 'done' | 'accepted' | 'rejected';
  thinkTime?: number;
  thoughtLog?: string;
  onAccept?: () => void;
  onReject?: () => void;
}

export function ChatBubble({ type, content, status, thinkTime, thoughtLog, onAccept, onReject }: ChatBubbleProps) {
  if (type === 'user') {
    return (
      <div className="flex justify-end my-5 w-full pr-4">
        <div className="bg-[#1B2559] text-white px-5 py-3 rounded-[20px] rounded-tr-[4px] max-w-[85%] shadow-md text-[14px] leading-relaxed">
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col my-5 w-full max-w-[92%] pl-4">
      <div className="bg-white rounded-[20px] rounded-tl-[4px] shadow-[0_2px_16px_rgba(0,0,0,0.04)] border border-gray-100 p-5 space-y-4 overflow-hidden">
      {(status === 'scanning' || status === 'thinking' || status === 'editing' || status === 'done' || status === 'accepted' || status === 'rejected') && (
        <div className="flex items-center space-x-2 text-gray-500 text-[13px] font-medium">
          {status === 'scanning' ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} className="text-gray-400"/>}
          <span>{status === 'scanning' ? '문서 구조 스캔 중' : '문서 스캔 완료'}</span>
        </div>
      )}

      {(status === 'thinking' || status === 'editing' || status === 'done' || status === 'accepted' || status === 'rejected') && (
        <div className="flex flex-col space-y-2">
          <div className="flex items-center space-x-2 font-bold text-[13px]">
             {status === 'thinking' ? <Loader2 className="animate-spin text-blue-500" size={16} /> : <Check size={16} className="text-[#1B2559]"/>}
             <span className={status === 'thinking' ? 'text-blue-600' : 'text-[#1B2559]'}>{status === 'thinking' ? '문맥을 파악하고 해결책 생성 중...' : `${thinkTime || 3}초 동안 분석 완료`}</span>
          </div>
          {thoughtLog && (
            <div className="pl-4 text-gray-500 text-[12px] whitespace-pre-wrap border-l-2 border-gray-200/60 ml-2 py-1 bg-gray-50/50 rounded-r-md leading-relaxed">
              {thoughtLog}
            </div>
          )}
        </div>
      )}

      {(status === 'editing' || status === 'done' || status === 'accepted' || status === 'rejected') && (
        <div className="flex flex-col space-y-2 mt-2">
          <div className="flex items-center space-x-2 font-bold text-[13px]">
            {status === 'editing' ? <Loader2 className="animate-spin text-blue-500" size={16} /> : <Check size={16} className="text-[#1B2559]"/>}
            <span className={status === 'editing' ? 'text-blue-600' : 'text-[#1B2559]'}>{status === 'editing' ? 'HWP 화면 엔진 제어 중...' : '문서 편집 처리 완료'}</span>
          </div>
          {(status === 'done' || status === 'accepted' || status === 'rejected') && content && (
            <div className={`pl-6 text-[14px] mt-2 whitespace-pre-wrap leading-relaxed ${status === 'rejected' ? 'text-red-500 font-medium' : 'text-gray-800'}`}>
              {content}
            </div>
          )}
        </div>
      )}

      {status === 'done' && (
        <div className="flex space-x-3 mt-6 pt-5 border-t border-gray-100">
          <button 
            onClick={onAccept}
            className="flex-1 bg-[#1B2559] text-white shadow-sm rounded-xl py-3 flex items-center justify-center space-x-2 hover:bg-[#11183c] font-bold text-[13px] transition"
          >
            <Check size={16} />
            <span>AI 편집 수락</span>
          </button>
          <button 
            onClick={onReject}
            className="flex-1 bg-white border border-gray-200 shadow-sm rounded-xl py-3 flex items-center justify-center space-x-2 hover:bg-gray-50 text-gray-600 font-bold text-[13px] transition"
          >
            <X size={16} />
            <span>복구 (거절)</span>
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
