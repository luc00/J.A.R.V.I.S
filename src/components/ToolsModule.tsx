import type { MouseEvent } from 'react';
import {
  BarChart3,
  BookOpen,
  Box,
  Calendar,
  Globe,
  Hand,
  Lightbulb,
  MessageSquareText,
  Mic,
  MicOff,
  Network,
  Power,
  Printer,
  Settings,
  Video,
  VideoOff,
} from 'lucide-react';
import type { Position } from '../types/ada';

interface ToolsModuleProps {
  isConnected: boolean;
  isMuted: boolean;
  isVideoOn: boolean;
  isHandTrackingEnabled: boolean;
  showSettings: boolean;
  showKasaWindow: boolean;
  showPrinterWindow: boolean;
  showCadWindow: boolean;
  showBrowserWindow: boolean;
  showSourcesWindow: boolean;
  showAgendaWindow: boolean;
  showReportsWindow: boolean;
  showKnowledgeWindow: boolean;
  missingCriticalCount: number;
  subtitlesEnabled: boolean;
  isModularMode: boolean;
  activeDragElement: string | null;
  position: Position;
  onTogglePower: () => void;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onToggleSettings: () => void;
  onToggleHand: () => void;
  onToggleKasa: () => void;
  onTogglePrinter: () => void;
  onToggleCad: () => void;
  onToggleBrowser: () => void;
  onToggleSources: () => void;
  onToggleAgenda: () => void;
  onToggleReports: () => void;
  onToggleKnowledge: () => void;
  onToggleSubtitles: () => void;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  zIndex: number;
}

export default function ToolsModule({
  isConnected,
  isMuted,
  isVideoOn,
  isHandTrackingEnabled,
  showSettings,
  showKasaWindow,
  showPrinterWindow,
  showCadWindow,
  showBrowserWindow,
  showSourcesWindow,
  showAgendaWindow,
  showReportsWindow,
  showKnowledgeWindow,
  missingCriticalCount,
  subtitlesEnabled,
  isModularMode,
  activeDragElement,
  position,
  onTogglePower,
  onToggleMute,
  onToggleVideo,
  onToggleSettings,
  onToggleHand,
  onToggleKasa,
  onTogglePrinter,
  onToggleCad,
  onToggleBrowser,
  onToggleSources,
  onToggleAgenda,
  onToggleReports,
  onToggleKnowledge,
  onToggleSubtitles,
  onMouseDown,
  zIndex,
}: ToolsModuleProps) {
  const idleBtn = 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300';

  return (
    <nav
      id="tools"
      aria-label="J.A.R.V.I.S Tool Dock"
      onMouseDown={onMouseDown}
      className={`absolute px-3 sm:px-5 py-2 transition-shadow duration-200 bg-white/95 border border-slate-200 shadow-[0_10px_34px_rgba(15,23,42,0.09)] rounded-full max-w-[calc(100vw-16px)] overflow-x-auto scrollbar-hide pointer-events-auto ${
        isModularMode
          ? activeDragElement === 'tools'
            ? 'ring-2 ring-emerald-500'
            : 'ring-1 ring-amber-400'
          : ''
      }`}
      style={{
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -50%)',
        zIndex,
      }}
    >
      <div className="flex justify-start sm:justify-center items-center gap-2 sm:gap-3 relative z-10 min-w-max">
        <button
          type="button"
          onClick={onTogglePower}
          aria-label={isConnected ? 'Power off J.A.R.V.I.S' : 'Power on J.A.R.V.I.S'}
          aria-pressed={isConnected}
          title="Power"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            isConnected
              ? 'border-emerald-500 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : 'border-slate-300 bg-slate-100 text-slate-400 hover:bg-slate-200'
          }`}
        >
          <Power size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          disabled={!isConnected}
          aria-label={isMuted ? 'Unmute live microphone' : 'Mute live microphone'}
          aria-pressed={!isMuted}
          title={isMuted ? 'Unmute Live Voice' : 'Mute Live Voice'}
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            !isConnected
              ? 'border-slate-200 text-slate-300 cursor-not-allowed'
              : isMuted
                ? 'border-red-400 bg-red-50 text-red-600 hover:bg-red-100'
                : 'border-sky-500 bg-sky-50 text-sky-700 hover:bg-sky-100'
          }`}
        >
          {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
        </button>

        <button
          type="button"
          onClick={onToggleVideo}
          aria-label={isVideoOn ? 'Disable camera feed' : 'Enable camera feed'}
          aria-pressed={isVideoOn}
          title="Camera Vision"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            isVideoOn
              ? 'border-purple-500 bg-purple-50 text-purple-700 hover:bg-purple-100'
              : idleBtn
          }`}
        >
          {isVideoOn ? <Video size={18} /> : <VideoOff size={18} />}
        </button>

        <button
          type="button"
          onClick={onToggleSettings}
          aria-label="Toggle Settings"
          aria-pressed={showSettings}
          title="Settings"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showSettings
              ? 'border-sky-500 bg-sky-50 text-sky-700 hover:bg-sky-100'
              : idleBtn
          }`}
        >
          <Settings size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleHand}
          aria-label="Toggle Hand Gesture Tracking"
          aria-pressed={isHandTrackingEnabled}
          title="Hand Tracking"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            isHandTrackingEnabled
              ? 'border-orange-500 bg-orange-50 text-orange-700 hover:bg-orange-100'
              : idleBtn
          }`}
        >
          <Hand size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleKasa}
          aria-label="Toggle Smart Home Control"
          aria-pressed={showKasaWindow}
          title="Kasa Smart Lights"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showKasaWindow
              ? 'border-amber-500 bg-amber-50 text-amber-700 hover:bg-amber-100'
              : idleBtn
          }`}
        >
          <Lightbulb size={18} />
        </button>

        <button
          type="button"
          onClick={onTogglePrinter}
          aria-label="Toggle 3D Printers Window"
          aria-pressed={showPrinterWindow}
          title="3D Printers"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showPrinterWindow
              ? 'border-emerald-500 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : idleBtn
          }`}
        >
          <Printer size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleCad}
          aria-label="Toggle 3D CAD Engine"
          aria-pressed={showCadWindow}
          title="CAD Engine"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showCadWindow
              ? 'border-sky-500 bg-sky-50 text-sky-700 hover:bg-sky-100'
              : idleBtn
          }`}
        >
          <Box size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleBrowser}
          aria-label="Toggle Web Agent Browser"
          aria-pressed={showBrowserWindow}
          title="Web Agent"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showBrowserWindow
              ? 'border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-100'
              : idleBtn
          }`}
        >
          <Globe size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleSources}
          aria-label="Apri Fonti e Rete Neurale"
          aria-pressed={showSourcesWindow}
          title="Fonti Autorizzate"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showSourcesWindow
              ? 'border-teal-500 bg-teal-50 text-teal-700 hover:bg-teal-100'
              : idleBtn
          }`}
        >
          <Network size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleKnowledge}
          aria-label="Apri Memoria, Profilo e Info Mancanti"
          aria-pressed={showKnowledgeWindow}
          title="Cosa sa J.A.R.V.I.S"
          className={`relative p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showKnowledgeWindow
              ? 'border-sky-500 bg-sky-50 text-sky-700 hover:bg-sky-100'
              : idleBtn
          }`}
        >
          <BookOpen size={18} />
          {missingCriticalCount > 0 && !showKnowledgeWindow && (
            <span
              className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white"
              aria-hidden="true"
            />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleAgenda}
          aria-label="Apri Agenda e Appuntamenti"
          aria-pressed={showAgendaWindow}
          title="Agenda"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showAgendaWindow
              ? 'border-emerald-500 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : idleBtn
          }`}
        >
          <Calendar size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleReports}
          aria-label="Apri Resoconti e Telefono"
          aria-pressed={showReportsWindow}
          title="Resoconti"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            showReportsWindow
              ? 'border-amber-500 bg-amber-50 text-amber-700 hover:bg-amber-100'
              : idleBtn
          }`}
        >
          <BarChart3 size={18} />
        </button>

        <button
          type="button"
          onClick={onToggleSubtitles}
          aria-label={subtitlesEnabled ? 'Chiudi barra chat e sottotitoli' : 'Apri barra chat e sottotitoli'}
          aria-pressed={subtitlesEnabled}
          title="Chat & Sottotitoli"
          className={`p-2 sm:p-2.5 rounded-full border transition-all duration-150 cursor-pointer ${
            subtitlesEnabled
              ? 'border-sky-500 bg-sky-50 text-sky-700 hover:bg-sky-100'
              : idleBtn
          }`}
        >
          <MessageSquareText size={18} />
        </button>
      </div>
    </nav>
  );
}
