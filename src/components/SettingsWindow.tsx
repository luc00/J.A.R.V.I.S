import { useState, type ChangeEvent } from 'react';
import { FolderPlus, Layout, RotateCcw, X } from 'lucide-react';
import type { AdaSettings, ToolId } from '../types/ada';
import { TOOL_DEFINITIONS } from '../utils/adaState';
import { LIVE_MALE_VOICES, type LiveVoiceOption } from '../utils/voiceSelector';

interface SettingsWindowProps {
  settings: AdaSettings;
  projects: string[];
  currentProject: string;
  isModularMode: boolean;
  micDevices: MediaDeviceInfo[];
  speakerDevices: MediaDeviceInfo[];
  webcamDevices: MediaDeviceInfo[];
  selectedMicId: string;
  selectedSpeakerId: string;
  selectedWebcamId: string;
  selectedLiveVoice: LiveVoiceOption['id'];
  onSelectLiveVoice: (voice: LiveVoiceOption['id']) => void;
  onSelectMic: (id: string) => void;
  onSelectSpeaker: (id: string) => void;
  onSelectWebcam: (id: string) => void;
  onUpdateSettings: (patch: Partial<AdaSettings>) => void;
  onTogglePermission: (toolId: ToolId) => void;
  onToggleModularMode: () => void;
  onCreateProject: (name: string) => void;
  onSwitchProject: (name: string) => void;
  onMemoryUpload: (filename: string, content: string) => void;
  onResetWorkspace?: () => void;
  onClose: () => void;
}

export default function SettingsWindow({
  settings,
  projects,
  currentProject,
  isModularMode,
  micDevices,
  speakerDevices,
  webcamDevices,
  selectedMicId,
  selectedSpeakerId,
  selectedWebcamId,
  selectedLiveVoice,
  onSelectLiveVoice,
  onSelectMic,
  onSelectSpeaker,
  onSelectWebcam,
  onUpdateSettings,
  onTogglePermission,
  onToggleModularMode,
  onCreateProject,
  onSwitchProject,
  onMemoryUpload,
  onResetWorkspace,
  onClose,
}: SettingsWindowProps) {
  const [newProjectName, setNewProjectName] = useState('');

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onMemoryUpload(file.name, text);
    e.target.value = '';
  };

  return (
    <aside
      aria-label="Settings Window"
      className="fixed top-14 right-4 sm:right-6 bg-white border border-slate-200 p-4 rounded-2xl z-[90] w-80 max-w-[calc(100vw-32px)] max-h-[calc(100vh-120px)] overflow-y-auto custom-scrollbar shadow-[0_14px_45px_rgba(15,23,42,0.12)]"
    >
      <div className="flex justify-between items-center mb-4 border-b border-slate-200 pb-2">
        <h2 className="text-slate-900 font-bold text-sm uppercase tracking-widest">Settings</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Settings"
          className="text-slate-500 hover:text-slate-900 p-0.5 cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Project Workspace */}
      <div className="mb-5">
        <h3 className="text-sky-700 font-bold mb-2 text-[11px] uppercase tracking-wider">
          Project Workspace
        </h3>
        <div className="space-y-2">
          <select
            aria-label="Active Project"
            value={currentProject}
            onChange={(e) => onSwitchProject(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs text-slate-900 focus:border-sky-500 outline-none"
          >
            {projects.map((p) => (
              <option key={p} value={p}>
                {p.toUpperCase()}
              </option>
            ))}
          </select>
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (newProjectName.trim()) {
                onCreateProject(newProjectName.trim());
                setNewProjectName('');
              }
            }}
          >
            <input
              type="text"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="New project name..."
              className="flex-1 bg-white border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-900 focus:border-sky-500 outline-none"
            />
            <button
              type="submit"
              aria-label="Create project"
              className="px-2.5 rounded border border-sky-600 bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
            >
              <FolderPlus size={14} />
            </button>
          </form>
        </div>
      </div>

      {/* Security & Layout */}
      <div className="mb-5 space-y-2">
        <h3 className="text-sky-700 font-bold text-[11px] uppercase tracking-wider">
          Security &amp; Layout
        </h3>
        <div className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded border border-slate-200">
          <span className="text-slate-700">Face Authentication Lock</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.face_auth_enabled}
            aria-label="Toggle Face Authentication"
            onClick={() => onUpdateSettings({ face_auth_enabled: !settings.face_auth_enabled })}
            className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
              settings.face_auth_enabled ? 'bg-sky-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`block w-3.5 h-3.5 bg-white rounded-full transition-transform ${
                settings.face_auth_enabled ? 'translate-x-[19px]' : 'translate-x-[3px]'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded border border-slate-200">
          <span className="text-slate-700 flex items-center gap-1.5">
            <Layout size={12} /> Modular Drag Layout
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isModularMode}
            aria-label="Toggle Modular Drag Layout"
            onClick={onToggleModularMode}
            className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
              isModularMode ? 'bg-amber-500' : 'bg-slate-300'
            }`}
          >
            <span
              className={`block w-3.5 h-3.5 bg-white rounded-full transition-transform ${
                isModularMode ? 'translate-x-[19px]' : 'translate-x-[3px]'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Audio / Video Devices */}
      <div className="mb-5 space-y-2.5">
        <div>
          <label htmlFor="voice-select" className="block text-sky-700 font-bold mb-1 text-[11px] uppercase tracking-wider">
            Voce J.A.R.V.I.S (Live)
          </label>
          <select
            id="voice-select"
            value={selectedLiveVoice}
            onChange={(e) => onSelectLiveVoice(e.target.value as LiveVoiceOption['id'])}
            className="w-full bg-slate-50 border border-slate-200 rounded p-1.5 text-xs text-slate-900 outline-none focus:border-sky-500"
          >
            {LIVE_MALE_VOICES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label} — {v.description}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="mic-select" className="block text-sky-700 font-bold mb-1 text-[11px] uppercase tracking-wider">
            Microphone
          </label>
          <select
            id="mic-select"
            value={selectedMicId}
            onChange={(e) => onSelectMic(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded p-1.5 text-xs text-slate-900 outline-none"
          >
            <option value="">Default Microphone</option>
            {micDevices.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Microphone ${i + 1}`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="spk-select" className="block text-sky-700 font-bold mb-1 text-[11px] uppercase tracking-wider">
            Speaker
          </label>
          <select
            id="spk-select"
            value={selectedSpeakerId}
            onChange={(e) => onSelectSpeaker(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded p-1.5 text-xs text-slate-900 outline-none"
          >
            <option value="">Default Speaker</option>
            {speakerDevices.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Speaker ${i + 1}`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="cam-select" className="block text-sky-700 font-bold mb-1 text-[11px] uppercase tracking-wider">
            Webcam
          </label>
          <select
            id="cam-select"
            value={selectedWebcamId}
            onChange={(e) => onSelectWebcam(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded p-1.5 text-xs text-slate-900 outline-none"
          >
            <option value="">Default Camera</option>
            {webcamDevices.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Camera ${i + 1}`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Gesture Control */}
      <div className="mb-5 space-y-2.5">
        <div className="flex justify-between items-center">
          <label htmlFor="cursor-sens" className="text-sky-700 font-bold text-[11px] uppercase tracking-wider">
            Cursor Sensitivity
          </label>
          <span className="text-xs text-slate-700 font-bold">{settings.cursor_sensitivity.toFixed(1)}x</span>
        </div>
        <input
          id="cursor-sens"
          type="range"
          min={1}
          max={5}
          step={0.1}
          value={settings.cursor_sensitivity}
          onChange={(e) => onUpdateSettings({ cursor_sensitivity: Number(e.target.value) })}
          className="w-full accent-sky-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
        />
        <div className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded border border-slate-200">
          <span className="text-slate-700">Flip Camera Horizontal</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.camera_flipped}
            aria-label="Toggle Flip Camera Horizontal"
            onClick={() => onUpdateSettings({ camera_flipped: !settings.camera_flipped })}
            className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
              settings.camera_flipped ? 'bg-sky-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`block w-3.5 h-3.5 bg-white rounded-full transition-transform ${
                settings.camera_flipped ? 'translate-x-[19px]' : 'translate-x-[3px]'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Tool Confirmations */}
      <div className="mb-5">
        <h3 className="text-sky-700 font-bold mb-2 text-[11px] uppercase tracking-wider">
          Tool Confirmations
        </h3>
        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
          {TOOL_DEFINITIONS.map((tool) => {
            const isRequired = settings.tool_permissions[tool.id];
            return (
              <div
                key={tool.id}
                className="flex items-center justify-between text-xs bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200"
              >
                <span className="text-slate-700">{tool.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isRequired}
                  aria-label={`Require confirmation for ${tool.label}`}
                  onClick={() => onTogglePermission(tool.id)}
                  className={`relative w-8 h-4 rounded-full transition-colors cursor-pointer ${
                    isRequired ? 'bg-sky-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`block w-3 h-3 bg-white rounded-full transition-transform ${
                      isRequired ? 'translate-x-[18px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Memory Upload */}
      <div>
        <h3 className="text-sky-700 font-bold mb-1.5 text-[11px] uppercase tracking-wider">
          Memory Data
        </h3>
        <label htmlFor="memory-upload" className="block text-[10px] text-slate-500 uppercase mb-1">
          Upload Memory Text (.txt)
        </label>
        <input
          id="memory-upload"
          type="file"
          accept=".txt"
          onChange={handleFile}
          className="w-full text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded p-1.5 file:mr-2 file:py-1 file:px-2 file:rounded-full file:border-0 file:text-[10px] file:font-semibold file:bg-sky-100 file:text-sky-700 hover:file:bg-sky-200 cursor-pointer"
        />
      </div>

      {onResetWorkspace && (
        <div className="mt-5 pt-4 border-t border-slate-200">
          <h3 className="text-red-700 font-bold mb-1.5 text-[11px] uppercase tracking-wider">
            Clean Reset
          </h3>
          <p className="text-[10px] text-slate-500 mb-2 leading-snug">
            Azzera tutti i dati salvati in questo browser e riavvia la procedura guidata di primo avvio.
          </p>
          <button
            type="button"
            onClick={onResetWorkspace}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
          >
            <RotateCcw size={12} /> Ripristina stato pulito
          </button>
        </div>
      )}
    </aside>
  );
}
