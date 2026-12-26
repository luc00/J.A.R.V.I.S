import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import AgendaWindow from './components/AgendaWindow';
import AssistantDrawer from './components/AssistantDrawer';
import AuthLock from './components/AuthLock';
import BrainSourcesWindow from './components/BrainSourcesWindow';
import BrowserWindow from './components/BrowserWindow';
import CadWindow from './components/CadWindow';
import CallAlertOverlay from './components/CallAlertOverlay';
import ClickRippleLayer from './components/ClickRippleLayer';
import ConfirmationPopup from './components/ConfirmationPopup';
import KasaWindow from './components/KasaWindow';
import KnowledgeWindow, { type KnowledgeTab } from './components/KnowledgeWindow';
import LandingPage, { type SelectedOS } from './components/LandingPage';
import MemoryPrompt from './components/MemoryPrompt';
import NeuralBrain3D from './components/NeuralBrain3D';
import OnboardingWizard from './components/OnboardingWizard';
import PrinterWindow from './components/PrinterWindow';
import ReportWindow, {
  type PhoneBridgeStatus,
  type PhoneCallFeedback,
} from './components/ReportWindow';
import SettingsWindow from './components/SettingsWindow';
import ToolsModule from './components/ToolsModule';
import TopAudioBar from './components/TopAudioBar';
import {
  formatAppointmentBriefing,
  generateExecutiveReport,
  getNextAppointment,
  hasAppointmentConflict,
  type Appointment,
  type BusinessTask,
  type PhoneCallEvent,
  type TaskPriority,
} from './features/jarvis_abilities/businessLogic';
import { LoopGuard } from './features/jarvis_abilities/loopguard';
import { classifyAction } from './features/jarvis_abilities/safety';
import {
  buildBrainContextSummary,
  MAX_BRAIN_NODES,
  searchAuthorizedSources,
  type BrainSourceNode,
} from './features/jarvis_abilities/secondbrain';
import {
  prepareSourcesForStorage,
  searchFoldersForPrompt,
} from './features/jarvis_abilities/folderReader';
import {
  analyzeKnowledgeGaps,
  buildProfilePromptContext,
  DEFAULT_USER_PROFILE,
  normalizeUserProfile,
  type FactCategory,
  type KnowledgeFact,
  type ProfileFieldKey,
  type UserKnowledgeProfile,
} from './features/jarvis_abilities/userProfile';
import { useLiveVoice } from './hooks/useLiveVoice';
import { appendTranscriptChunk } from './utils/audioResample';
import {
  formatToolResultsFallback,
  type ExecutedToolResult,
} from './utils/toolReplyFallback';
import {
  DEFAULT_EMPTY_ONBOARDING,
  isOnboardingComplete,
  normalizeOnboardingConfig,
  type OnboardingConfig,
} from './utils/onboardingState';
import { detectIsStandalone, shouldBypassLanding } from './utils/entryMode';
import { isValidE164, normalizePhoneNumber } from './utils/phoneBridge';
import {
  CALM_MALE_TTS_CONFIG,
  DEFAULT_LIVE_VOICE,
  isAllowedLiveVoice,
  pickBestItalianMaleVoice,
  type LiveVoiceOption,
} from './utils/voiceSelector';
import type {
  AdaSettings,
  BrowserState,
  CadRetryInfo,
  CadSpec,
  ChatMessage,
  ConfirmationRequest,
  KasaDevice,
  PendingToolExecution,
  Position,
  PrinterDevice,
  ProjectRecord,
  SlicingProgress,
  ToolId,
  WindowId,
} from './types/ada';
import {
  bringsWindowToFront,
  clampBrightness,
  clampHue,
  colorNameToHsv,
  DEFAULT_KASA_DEVICES,
  DEFAULT_PRINTERS,
  DEFAULT_SETTINGS,
  formatClockTime,
  formatMemoryTranscript,
  requiresConfirmation,
  sanitizeProjectName,
} from './utils/adaState';
import { DEFAULT_CAD_SPEC, sanitizeCadSpec } from './utils/cadBuilder';

const STORAGE_KEY = 'ada_v2_workspace_state_v1';

interface SavedWorkspace {
  settings: AdaSettings;
  projects: Record<string, ProjectRecord>;
  currentProject: string;
  kasaDevices: KasaDevice[];
  printers: PrinterDevice[];
  messages: ChatMessage[];
  brainSources?: BrainSourceNode[];
  appointments?: Appointment[];
  businessTasks?: BusinessTask[];
  callLogs?: PhoneCallEvent[];
  userPhoneNumber?: string;
  userProfile?: UserKnowledgeProfile;
  knowledgeFacts?: KnowledgeFact[];
  subtitlesEnabled?: boolean;
  ttsEnabled?: boolean;
  onboarding?: OnboardingConfig;
}

function makeDefaultProject(name: string): ProjectRecord {
  return {
    name,
    createdAt: new Date().toISOString(),
    files: [
      {
        path: 'README.md',
        content: `# ${name.toUpperCase()}\nJ.A.R.V.I.S workspace project initialized.\n`,
        updatedAt: new Date().toISOString(),
      },
    ],
    memories: [],
    cadSpec: DEFAULT_CAD_SPEC,
  };
}

function loadWorkspace(): SavedWorkspace {
  const fallback: SavedWorkspace = {
    settings: DEFAULT_SETTINGS,
    projects: { default: makeDefaultProject('default') },
    currentProject: 'default',
    kasaDevices: DEFAULT_KASA_DEVICES,
    printers: DEFAULT_PRINTERS,
    brainSources: [],
    appointments: [],
    businessTasks: [],
    callLogs: [],
    userPhoneNumber: '',
    userProfile: DEFAULT_USER_PROFILE,
    knowledgeFacts: [],
    subtitlesEnabled: true,
    ttsEnabled: false,
    onboarding: DEFAULT_EMPTY_ONBOARDING,
    messages: [
      {
        id: 'boot-1',
        sender: 'ADA',
        text: 'Buongiorno, signore. Il workspace è pulito e pronto: collega le tue fonti, configura il profilo o dimmi pure da dove vogliamo partire.',
        time: formatClockTime(),
      },
    ],
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedWorkspace>;
    const projects =
      parsed.projects && Object.keys(parsed.projects).length > 0
        ? parsed.projects
        : fallback.projects;
    const currentProject =
      parsed.currentProject && projects[parsed.currentProject]
        ? parsed.currentProject
        : Object.keys(projects)[0];

    return {
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        tool_permissions: {
          ...DEFAULT_SETTINGS.tool_permissions,
          ...(parsed.settings?.tool_permissions || {}),
        },
      },
      projects,
      currentProject,
      kasaDevices: Array.isArray(parsed.kasaDevices) && parsed.kasaDevices.length > 0 ? parsed.kasaDevices : DEFAULT_KASA_DEVICES,
      printers: Array.isArray(parsed.printers) && parsed.printers.length > 0 ? parsed.printers : DEFAULT_PRINTERS,
      messages:
        Array.isArray(parsed.messages) && parsed.messages.length > 0
          ? parsed.messages.map((m) =>
              m.id === 'boot-1' && m.text.includes('A.D.A')
                ? {
                    ...m,
                    text: 'J.A.R.V.I.S online. La rete neurale, le fonti autorizzate, l’agenda, i resoconti e i sottotitoli live sono pronti.',
                  }
                : m
            )
          : fallback.messages,
      brainSources: Array.isArray(parsed.brainSources) ? parsed.brainSources : [],
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
      businessTasks: Array.isArray(parsed.businessTasks) ? parsed.businessTasks : [],
      callLogs: Array.isArray(parsed.callLogs) ? parsed.callLogs : [],
      userPhoneNumber:
        typeof parsed.userPhoneNumber === 'string' ? parsed.userPhoneNumber.trim() : '',
      userProfile: normalizeUserProfile(parsed.userProfile),
      knowledgeFacts: Array.isArray(parsed.knowledgeFacts) ? parsed.knowledgeFacts : [],
      subtitlesEnabled: typeof parsed.subtitlesEnabled === 'boolean' ? parsed.subtitlesEnabled : true,
      ttsEnabled: typeof parsed.ttsEnabled === 'boolean' ? parsed.ttsEnabled : false,
      onboarding: normalizeOnboardingConfig(parsed.onboarding),
    };
  } catch {
    return fallback;
  }
}

function computeInitialPositions(w: number, h: number): Record<WindowId, Position> {
  const cx = w / 2;
  const isNarrow = w < 720;
  const vizCenterY = h / 2;
  const chatCenterY = isNarrow ? h - 144 : h - 146;
  return {
    visualizer: { x: cx, y: vizCenterY },
    chat: { x: cx, y: chatCenterY },
    tools: { x: cx, y: Math.max(120, h - 98) },
    video: { x: w - 180, y: h - 140 },
    cad: { x: isNarrow ? cx : Math.min(w - 245, cx + 470), y: Math.max(270, h * 0.48) },
    browser: { x: isNarrow ? cx : Math.max(265, cx - 450), y: Math.max(270, h * 0.48) },
    kasa: { x: isNarrow ? cx : Math.min(w - 175, cx + 520), y: Math.max(255, h * 0.32) },
    printer: { x: isNarrow ? cx : Math.max(205, cx - 500), y: Math.max(265, h * 0.33) },
    sources: { x: isNarrow ? cx : Math.max(212, cx - 510), y: Math.max(305, h * 0.42) },
    agenda: { x: isNarrow ? cx : Math.min(w - 205, cx + 510), y: Math.max(280, h * 0.35) },
    reports: { x: isNarrow ? cx : Math.min(w - 215, cx + 500), y: Math.max(370, h * 0.52) },
    knowledge: { x: isNarrow ? cx : Math.max(225, cx - 495), y: Math.max(310, h * 0.45) },
  };
}

export default function App() {
  const initialRef = useRef<SavedWorkspace | null>(null);
  if (!initialRef.current) initialRef.current = loadWorkspace();
  const initial = initialRef.current;

  const [settings, setSettings] = useState<AdaSettings>(initial.settings);
  const [projects, setProjects] = useState<Record<string, ProjectRecord>>(initial.projects);
  const [currentProject, setCurrentProject] = useState<string>(initial.currentProject);
  const [kasaDevices, setKasaDevices] = useState<KasaDevice[]>(initial.kasaDevices);
  const [printers, setPrinters] = useState<PrinterDevice[]>(initial.printers);
  const [messages, setMessages] = useState<ChatMessage[]>(initial.messages);
  const [brainSources, setBrainSources] = useState<BrainSourceNode[]>(initial.brainSources ?? []);
  const [appointments, setAppointments] = useState<Appointment[]>(initial.appointments ?? []);
  const [businessTasks, setBusinessTasks] = useState<BusinessTask[]>(initial.businessTasks ?? []);
  const [callLogs, setCallLogs] = useState<PhoneCallEvent[]>(initial.callLogs ?? []);
  const [userPhoneNumber, setUserPhoneNumber] = useState<string>(initial.userPhoneNumber ?? '');
  const [onboarding, setOnboarding] = useState<OnboardingConfig>(
    initial.onboarding ?? DEFAULT_EMPTY_ONBOARDING
  );
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return !isOnboardingComplete(initial.onboarding);
    return !shouldBypassLanding({
      onboardingComplete: isOnboardingComplete(initial.onboarding),
      search: window.location.search,
      isStandalone: detectIsStandalone(),
    });
  });
  const [selectedOS, setSelectedOS] = useState<SelectedOS | null>(null);
  // Ephemeral session token kept in React memory only (never written to localStorage)
  const [, setSessionToken] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserKnowledgeProfile>(
    initial.userProfile ?? DEFAULT_USER_PROFILE
  );
  const [knowledgeFacts, setKnowledgeFacts] = useState<KnowledgeFact[]>(
    initial.knowledgeFacts ?? []
  );
  const [phoneBridgeStatus, setPhoneBridgeStatus] = useState<PhoneBridgeStatus>({
    checking: true,
    configured: false,
    fromNumberMasked: null,
  });
  const [phoneCallFeedback, setPhoneCallFeedback] = useState<PhoneCallFeedback | null>(null);
  const [isCallingPhone, setIsCallingPhone] = useState<boolean>(false);
  const [activeCall, setActiveCall] = useState<PhoneCallEvent | null>(null);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState<boolean>(initial.subtitlesEnabled ?? true);
  const [ttsEnabled, setTtsEnabled] = useState<boolean>(initial.ttsEnabled ?? false);
  const [activeNodeIds, setActiveNodeIds] = useState<string[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  const [isLocked, setIsLocked] = useState<boolean>(initial.settings.face_auth_enabled);
  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [micBannerError, setMicBannerError] = useState<string | null>(null);
  const [isVideoOn, setIsVideoOn] = useState<boolean>(false);
  const [isHandTrackingEnabled, setIsHandTrackingEnabled] = useState<boolean>(false);
  const [isModularMode, setIsModularMode] = useState<boolean>(false);

  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showKasaWindow, setShowKasaWindow] = useState<boolean>(false);
  const [showPrinterWindow, setShowPrinterWindow] = useState<boolean>(false);
  const [showCadWindow, setShowCadWindow] = useState<boolean>(false);
  const [showBrowserWindow, setShowBrowserWindow] = useState<boolean>(false);
  const [showSourcesWindow, setShowSourcesWindow] = useState<boolean>(false);
  const [showAgendaWindow, setShowAgendaWindow] = useState<boolean>(false);
  const [showReportsWindow, setShowReportsWindow] = useState<boolean>(false);
  const [showKnowledgeWindow, setShowKnowledgeWindow] = useState<boolean>(false);
  const [knowledgeTab, setKnowledgeTab] = useState<KnowledgeTab>('missing');
  const [showChatDrawer, setShowChatDrawer] = useState<boolean>(false);
  const [showMemoryPrompt, setShowMemoryPrompt] = useState<boolean>(false);
  const [isMinimizedHud, setIsMinimizedHud] = useState<boolean>(false);

  const [inputValue, setInputValue] = useState<string>('');
  const [isChatBusy, setIsChatBusy] = useState<boolean>(false);
  const [replyPill, setReplyPill] = useState<{ text: string; isError?: boolean } | null>(null);
  const replyPillTimerRef = useRef<number | null>(null);

  // CAD state
  const activeProject = projects[currentProject] ?? projects.default ?? makeDefaultProject('default');
  const [cadGenerating, setCadGenerating] = useState<boolean>(false);
  const [cadThoughts, setCadThoughts] = useState<string[]>([]);
  const [cadError, setCadError] = useState<string | null>(null);
  const [cadRetryInfo, setCadRetryInfo] = useState<CadRetryInfo>({
    attempt: 1,
    maxAttempts: 3,
    error: null,
  });

  // Web Agent state
  const [browserState, setBrowserState] = useState<BrowserState>({
    query: '',
    summary: '',
    sources: [],
    logs: [],
    loading: false,
    error: null,
  });

  // 3D Printer slicing pipeline state
  const [slicingProgress, setSlicingProgress] = useState<SlicingProgress>({
    percent: 0,
    message: '',
    active: false,
    stage: 'idle',
  });

  // Tool confirmation modal state
  const [confirmationRequest, setConfirmationRequest] = useState<ConfirmationRequest | null>(null);
  const pendingResolverRef = useRef<((approved: boolean) => void) | null>(null);

  // Media devices
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [speakerDevices, setSpeakerDevices] = useState<MediaDeviceInfo[]>([]);
  const [webcamDevices, setWebcamDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState(() => localStorage.getItem('selectedMicId') || '');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState(() => localStorage.getItem('selectedSpeakerId') || '');
  const [selectedWebcamId, setSelectedWebcamId] = useState(() => localStorage.getItem('selectedWebcamId') || '');
  const [selectedLiveVoice, setSelectedLiveVoice] = useState<LiveVoiceOption['id']>(() => {
    const saved = localStorage.getItem('jarvisLiveVoice');
    return isAllowedLiveVoice(saved) ? saved : DEFAULT_LIVE_VOICE;
  });

  // Hand tracking & camera
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const [fps, setFps] = useState<number>(0);
  const [cursorPos, setCursorPos] = useState<Position>({ x: 0, y: 0 });
  const [isPinching, setIsPinching] = useState<boolean>(false);

  // Layout & Dragging
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  const [positions, setPositions] = useState<Record<WindowId, Position>>(() =>
    computeInitialPositions(window.innerWidth, window.innerHeight)
  );
  const [zOrder, setZOrder] = useState<string[]>([
    'visualizer',
    'chat',
    'tools',
    'video',
    'cad',
    'browser',
    'kasa',
    'printer',
    'sources',
    'agenda',
    'reports',
    'knowledge',
  ]);
  const [activeDragElement, setActiveDragElement] = useState<WindowId | null>(null);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const slicerTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const liveTurnSenderRef = useRef<'USER' | 'ADA' | null>(null);
  const liveTurnMsgIdRef = useRef<string | null>(null);
  const loopGuardRef = useRef<LoopGuard>(new LoopGuard({ maxRepeats: 3, windowMs: 25_000 }));

  const pulseNodes = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setActiveNodeIds(ids);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setActiveNodeIds([]);
    }, 3600);
  }, []);

  const speakText = useCallback(
    (text: string, force = false) => {
      if (!force && !ttsEnabled) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const runSpeak = () => {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          const voices = window.speechSynthesis.getVoices();
          const chosen = pickBestItalianMaleVoice(voices);
          if (chosen) utter.voice = chosen;
          utter.lang = chosen?.lang || CALM_MALE_TTS_CONFIG.lang;
          utter.rate = CALM_MALE_TTS_CONFIG.rate;
          utter.pitch = CALM_MALE_TTS_CONFIG.pitch;
          window.speechSynthesis.speak(utter);
        } catch {
          // Speech synthesis unavailable
        }
      };

      const existing = window.speechSynthesis.getVoices();
      if (existing.length > 0) {
        runSpeak();
      } else {
        window.speechSynthesis.addEventListener('voiceschanged', runSpeak, { once: true });
      }
    },
    [ttsEnabled]
  );

  // Persist workspace to localStorage
  useEffect(() => {
    try {
      const payload: SavedWorkspace = {
        settings,
        projects,
        currentProject,
        kasaDevices,
        printers,
        messages: messages.slice(-60),
        brainSources: prepareSourcesForStorage(brainSources),
        appointments,
        businessTasks,
        callLogs: callLogs.slice(0, 30),
        userPhoneNumber,
        userProfile,
        knowledgeFacts: knowledgeFacts.slice(0, 120),
        subtitlesEnabled,
        ttsEnabled,
        onboarding,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [
    settings,
    projects,
    currentProject,
    kasaDevices,
    printers,
    messages,
    brainSources,
    appointments,
    businessTasks,
    callLogs,
    userPhoneNumber,
    userProfile,
    knowledgeFacts,
    subtitlesEnabled,
    ttsEnabled,
    onboarding,
  ]);

  // Responsive resize recentering
  useEffect(() => {
    const onResize = () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      setViewport({ w: nw, h: nh });
      setPositions(computeInitialPositions(nw, nh));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Enumerate A/V devices and keep list fresh when headsets/mics connect or permissions change
  const refreshMediaDevices = useCallback(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((list) => {
        setMicDevices(list.filter((d) => d.kind === 'audioinput'));
        setSpeakerDevices(list.filter((d) => d.kind === 'audiooutput'));
        setWebcamDevices(list.filter((d) => d.kind === 'videoinput'));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshMediaDevices();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    md.addEventListener('devicechange', refreshMediaDevices);
    return () => {
      md.removeEventListener('devicechange', refreshMediaDevices);
    };
  }, [refreshMediaDevices]);

  const appendMessage = useCallback(
    (sender: ChatMessage['sender'], text: string, options?: { toolCall?: string; error?: boolean }) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sender,
          text,
          time: formatClockTime(),
          toolCall: options?.toolCall,
          error: options?.error,
        },
      ]);
    },
    []
  );

  const bringToFront = useCallback((id: WindowId) => {
    setZOrder((prev) => bringsWindowToFront(prev, id));
  }, []);

  const getZIndex = useCallback((id: WindowId) => 20 + zOrder.indexOf(id), [zOrder]);

  // Dragging logic
  const startDrag = useCallback(
    (e: MouseEvent<HTMLDivElement>, id: WindowId) => {
      bringToFront(id);
      const target = e.target as HTMLElement;
      const isHandle = Boolean(target.closest('[data-drag-handle]'));
      const canDragModular = isModularMode && (id === 'visualizer' || id === 'chat' || id === 'tools');
      if (!isHandle && !canDragModular) return;
      if (target.closest('button, input, textarea, select, a')) return;

      e.preventDefault();
      setActiveDragElement(id);
      dragOffsetRef.current = {
        x: e.clientX - positions[id].x,
        y: e.clientY - positions[id].y,
      };
    },
    [bringToFront, isModularMode, positions]
  );

  useEffect(() => {
    if (!activeDragElement) return;
    const onMove = (e: globalThis.MouseEvent) => {
      setPositions((prev) => ({
        ...prev,
        [activeDragElement]: {
          x: Math.max(40, Math.min(window.innerWidth - 40, e.clientX - dragOffsetRef.current.x)),
          y: Math.max(70, Math.min(window.innerHeight - 40, e.clientY - dragOffsetRef.current.y)),
        },
      }));
    };
    const onUp = () => setActiveDragElement(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [activeDragElement]);

  // Confirmation helper
  const askConfirmation = useCallback(
    (tool: ToolId | string, args: Record<string, unknown>): Promise<boolean> => {
      if (!requiresConfirmation(tool, settings.tool_permissions)) {
        return Promise.resolve(true);
      }
      return new Promise<boolean>((resolve) => {
        pendingResolverRef.current = resolve;
        setConfirmationRequest({
          id: `req-${Date.now()}`,
          tool,
          args,
        });
      });
    },
    [settings.tool_permissions]
  );

  const handleConfirmTool = () => {
    pendingResolverRef.current?.(true);
    pendingResolverRef.current = null;
    setConfirmationRequest(null);
  };

  const handleDenyTool = () => {
    pendingResolverRef.current?.(false);
    pendingResolverRef.current = null;
    setConfirmationRequest(null);
    appendMessage('SYSTEM', 'Execution denied by user.');
  };

  // CAD actions
  const runCadRequest = useCallback(
    async (mode: 'generate' | 'iterate', promptText: string) => {
      setShowCadWindow(true);
      bringToFront('cad');
      setCadGenerating(true);
      setCadError(null);
      setCadRetryInfo({ attempt: 1, maxAttempts: 3, error: null });
      setCadThoughts([
        mode === 'generate'
          ? `Initializing parametric CAD kernel for: "${promptText}"`
          : `Inspecting existing assembly "${activeProject.cadSpec?.name || 'Model'}"...`,
        'Requesting geometric primitive graph from Gemini...',
      ]);

      try {
        const res = await fetch(mode === 'generate' ? '/api/cad/generate' : '/api/cad/iterate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            mode === 'generate'
              ? { prompt: promptText }
              : { prompt: promptText, currentSpec: activeProject.cadSpec || DEFAULT_CAD_SPEC }
          ),
        });
        const data = (await res.json()) as {
          spec?: unknown;
          reasoning?: string[];
          error?: string;
        };
        if (!res.ok || data.error) {
          throw new Error(data.error || `CAD engine returned HTTP ${res.status}`);
        }
        const sanitized = sanitizeCadSpec(
          data.spec,
          mode === 'iterate' ? (activeProject.cadSpec?.version || 1) + 1 : 1
        );
        if (Array.isArray(data.reasoning) && data.reasoning.length > 0) {
          setCadThoughts((prev) => [...prev, ...data.reasoning!]);
        }
        setProjects((prev) => ({
          ...prev,
          [currentProject]: {
            ...(prev[currentProject] ?? makeDefaultProject(currentProject)),
            cadSpec: sanitized,
          },
        }));
        appendMessage(
          'ADA',
          `Ho preparato il modello CAD "${sanitized.name}" (${sanitized.parts.length} parti).`,
          { toolCall: mode === 'generate' ? 'generate_cad' : 'iterate_cad' }
        );
      } catch (err) {
        const msg = (err as Error)?.message || 'Failed to generate CAD model.';
        setCadError(msg);
        setCadThoughts((prev) => [...prev, `ERROR: ${msg}`]);
        appendMessage('SYSTEM', msg, { error: true });
      } finally {
        setCadGenerating(false);
      }
    },
    [activeProject.cadSpec, appendMessage, bringToFront, currentProject]
  );

  // Web Agent action
  const runWebAgent = useCallback(
    async (promptText: string) => {
      setShowBrowserWindow(true);
      bringToFront('browser');
      const stamp = new Date().toLocaleTimeString([], { hour12: false });
      setBrowserState({
        query: promptText,
        summary: '',
        sources: [],
        logs: [`[${stamp}] Launching grounded web search: "${promptText}"`],
        loading: true,
        error: null,
      });

      try {
        const res = await fetch('/api/web-agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: promptText }),
        });
        const data = (await res.json()) as {
          summary?: string;
          sources?: Array<{ url: string; title?: string }>;
          logs?: string[];
          error?: string;
        };
        if (!res.ok || data.error) {
          throw new Error(data.error || `Web Agent HTTP ${res.status}`);
        }
        setBrowserState({
          query: promptText,
          summary: data.summary || '',
          sources: Array.isArray(data.sources) ? data.sources : [],
          logs: (data.logs || ['Task complete.']).map((l) => `[${stamp}] ${l}`),
          loading: false,
          error: null,
        });
        return {
          ok: true,
          summary: data.summary || '',
          sources: Array.isArray(data.sources) ? data.sources : [],
        };
      } catch (err) {
        const msg = (err as Error)?.message || 'Web Agent request failed.';
        setBrowserState({
          query: promptText,
          summary: '',
          sources: [],
          logs: [`[${stamp}] ERROR: ${msg}`],
          loading: false,
          error: msg,
        });
        return { ok: false, error: msg };
      }
    },
    [bringToFront]
  );

  // Printer slicing -> upload -> print pipeline
  const startPrintPipeline = useCallback(
    (printerName: string, specToPrint?: CadSpec) => {
      const targetSpec = specToPrint || activeProject.cadSpec || DEFAULT_CAD_SPEC;
      const safeFile = `${sanitizeProjectName(targetSpec.name)}.gcode`;
      setShowPrinterWindow(true);
      bringToFront('printer');

      if (slicerTimerRef.current) window.clearInterval(slicerTimerRef.current);

      let pct = 5;
      setSlicingProgress({
        percent: pct,
        message: `Slicing ${targetSpec.name} for ${printerName}...`,
        active: true,
        stage: 'slicing',
        printerName,
        filename: safeFile,
      });

      slicerTimerRef.current = window.setInterval(() => {
        pct += 12;
        if (pct < 48) {
          setSlicingProgress({
            percent: pct,
            message: `Generating toolpaths (${pct}%)...`,
            active: true,
            stage: 'slicing',
            printerName,
            filename: safeFile,
          });
        } else if (pct < 82) {
          setSlicingProgress({
            percent: pct,
            message: `Uploading ${safeFile} to ${printerName}...`,
            active: true,
            stage: 'uploading',
            printerName,
            filename: safeFile,
          });
        } else {
          if (slicerTimerRef.current) {
            window.clearInterval(slicerTimerRef.current);
            slicerTimerRef.current = null;
          }
          setSlicingProgress({
            percent: 100,
            message: `Dispatched ${safeFile} to ${printerName}`,
            active: false,
            stage: 'printing',
            printerName,
            filename: safeFile,
          });
          setPrinters((prev) =>
            prev.map((p) =>
              p.name.toLowerCase() === printerName.toLowerCase() || p.host === printerName
                ? {
                    ...p,
                    status: {
                      state: 'printing',
                      progress_percent: 4,
                      filename: safeFile,
                      time_remaining: '42m',
                      temperatures: {
                        hotend: { current: 210, target: 220 },
                        bed: { current: 58, target: 60 },
                      },
                    },
                  }
                : p
            )
          );
          appendMessage(
            'ADA',
            `Slicing completato. Ho inviato "${safeFile}" a ${printerName}.`,
            { toolCall: 'print_stl' }
          );
        }
      }, 280);
    },
    [activeProject.cadSpec, appendMessage, bringToFront]
  );

  const knowledgeGapReport = useMemo(
    () =>
      analyzeKnowledgeGaps({
        profile: userProfile,
        facts: knowledgeFacts,
        sources: brainSources,
        phoneNumber: userPhoneNumber,
      }),
    [brainSources, knowledgeFacts, userPhoneNumber, userProfile]
  );

  const profilePromptContext = useMemo(
    () => buildProfilePromptContext(userProfile, knowledgeFacts, knowledgeGapReport),
    [knowledgeFacts, knowledgeGapReport, userProfile]
  );

  // Sync user profile & missing-info summary to server for live voice sessions
  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetch('/api/profile/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profilePromptContext }),
      }).catch(() => {});
    }, 350);
    return () => window.clearTimeout(id);
  }, [profilePromptContext]);

  const folderVoiceContext = useMemo(
    () => searchFoldersForPrompt(brainSources, '', 12000),
    [brainSources]
  );

  // Sync attached folder trees & excerpts to server for live voice sessions
  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetch('/api/brain/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderContext: folderVoiceContext }),
      }).catch(() => {});
    }, 450);
    return () => window.clearTimeout(id);
  }, [folderVoiceContext]);

  const executiveReport = useMemo(
    () =>
      generateExecutiveReport({
        sources: brainSources,
        tasks: businessTasks,
        appointments,
        calls: callLogs,
        printersTotal: printers.length,
        printersPrinting: printers.filter((p) => p.status.state === 'printing').length,
        lightsOn: kasaDevices.filter((d) => d.is_on).length,
        lightsTotal: kasaDevices.length,
      }),
    [appointments, brainSources, businessTasks, callLogs, kasaDevices, printers]
  );

  useEffect(() => {
    let active = true;
    fetch('/api/phone/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean; fromNumberMasked?: string | null } | null) => {
        if (!active) return;
        setPhoneBridgeStatus({
          checking: false,
          configured: Boolean(data?.configured),
          fromNumberMasked: typeof data?.fromNumberMasked === 'string' ? data.fromNumberMasked : null,
        });
      })
      .catch(() => {
        if (!active) return;
        setPhoneBridgeStatus({ checking: false, configured: false, fromNumberMasked: null });
      });
    return () => {
      active = false;
    };
  }, []);

  const launchPhoneCall = useCallback(
    async (reason: string, urgency: 'normal' | 'urgent' = 'urgent'): Promise<PhoneCallEvent> => {
      const cleanReason = reason.trim() || 'J.A.R.V.I.S richiede la tua attenzione.';
      const normalized = normalizePhoneNumber(userPhoneNumber);
      const displayNumber = normalized || 'Numero non configurato';
      const callId = `call-${Date.now()}`;

      const baseEvent: PhoneCallEvent = {
        id: callId,
        reason: cleanReason,
        urgency,
        phoneNumber: displayNumber,
        status: 'ringing',
        timestamp: new Date().toISOString(),
        mode: 'in_app_fallback',
      };

      if (!normalized || !isValidE164(normalized)) {
        setPhoneCallFeedback({
          tone: 'error',
          message: 'Inserisci un numero internazionale valido (es. +390000000000).',
        });
        setCallLogs((prev) => [baseEvent, ...prev]);
        setActiveCall(baseEvent);
        appendMessage('SYSTEM', `Alert in-app avviato (numero non valido): ${cleanReason}`, {
          toolCall: 'trigger_phone_call',
        });
        return baseEvent;
      }

      setIsCallingPhone(true);
      setPhoneCallFeedback({ tone: 'info', message: `Invio richiesta di chiamata verso ${normalized}...` });

      try {
        const res = await fetch('/api/phone/call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: normalized, reason: cleanReason, urgency }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          configured?: boolean;
          mode?: 'twilio' | 'in_app_fallback';
          sid?: string | null;
          error?: string;
        };

        if (res.ok && data.ok && data.mode === 'twilio') {
          const queuedEvent: PhoneCallEvent = {
            ...baseEvent,
            status: 'queued',
            mode: 'twilio',
            providerSid: data.sid ?? null,
          };
          setPhoneBridgeStatus((prev) => ({ ...prev, checking: false, configured: true }));
          setCallLogs((prev) => [queuedEvent, ...prev]);
          setPhoneCallFeedback({
            tone: 'ok',
            message: `Chiamata reale avviata via Twilio verso ${normalized}.`,
          });
          appendMessage('SYSTEM', `Chiamata Twilio avviata verso ${normalized}: ${cleanReason}`, {
            toolCall: 'trigger_phone_call',
          });
          return queuedEvent;
        }

        const isUnconfigured = data.configured === false || res.status === 503;
        const fallbackEvent: PhoneCallEvent = {
          ...baseEvent,
          status: isUnconfigured ? 'ringing' : 'failed',
          mode: 'in_app_fallback',
        };
        setCallLogs((prev) => [fallbackEvent, ...prev]);
        setActiveCall(fallbackEvent);
        setPhoneCallFeedback({
          tone: isUnconfigured ? 'info' : 'error',
          message:
            data.error ||
            'Bridge telefonico non disponibile: attivato alert vocale in-app.',
        });
        if (isUnconfigured) {
          setPhoneBridgeStatus({ checking: false, configured: false, fromNumberMasked: null });
        }
        appendMessage(
          'SYSTEM',
          `${isUnconfigured ? 'Alert in-app avviato (Twilio non configurato)' : 'Errore bridge telefonico, attivato alert in-app'}: ${cleanReason}`,
          { toolCall: 'trigger_phone_call', error: !isUnconfigured }
        );
        return fallbackEvent;
      } catch {
        setCallLogs((prev) => [baseEvent, ...prev]);
        setActiveCall(baseEvent);
        setPhoneCallFeedback({
          tone: 'error',
          message: 'Server non raggiungibile: attivato alert vocale in-app.',
        });
        appendMessage('SYSTEM', `Alert in-app avviato (errore di rete): ${cleanReason}`, {
          toolCall: 'trigger_phone_call',
          error: true,
        });
        return baseEvent;
      } finally {
        setIsCallingPhone(false);
      }
    },
    [appendMessage, userPhoneNumber]
  );

  // Unified tool executor (used by both /api/chat and /live WebSocket)
  const executeToolCall = useCallback(
    async (call: PendingToolExecution): Promise<unknown> => {
      const guardDecision = loopGuardRef.current.check(call.name, call.args);
      if (!guardDecision.allowed) {
        appendMessage('SYSTEM', guardDecision.reason || 'Azione bloccata da LoopGuard.', { error: true });
        return { status: 'blocked_loopguard', reason: guardDecision.reason };
      }

      const targetPath = typeof call.args.path === 'string' ? call.args.path : '';
      const safetyCheck = classifyAction({
        name: call.name,
        target: targetPath || String(call.args.target || ''),
        isWrite: call.name === 'write_file',
        readOnlyRoots: brainSources.filter((s) => s.readOnly).map((s) => s.pathOrRef),
      });
      if (safetyCheck.verdict === 'BLOCK') {
        appendMessage('SYSTEM', safetyCheck.reason, { error: true });
        return { status: 'blocked_by_guardrail', reason: safetyCheck.reason };
      }

      const approved = await askConfirmation(call.name, call.args);
      if (!approved) return { status: 'denied_by_user' };

      switch (call.name) {
        case 'generate_cad': {
          const p = String(call.args.prompt || '');
          const cadNode = brainSources.find((s) => s.category === 'app' && /cad/i.test(s.name));
          if (cadNode) pulseNodes([cadNode.id]);
          void runCadRequest('generate', p);
          return { status: 'started', prompt: p };
        }
        case 'iterate_cad': {
          const p = String(call.args.prompt || '');
          void runCadRequest('iterate', p);
          return { status: 'started', prompt: p };
        }
        case 'run_web_agent': {
          const p = String(call.args.prompt || '');
          const webRes = await runWebAgent(p);
          return webRes;
        }
        case 'create_project': {
          const name = sanitizeProjectName(String(call.args.name || 'new_project'));
          setProjects((prev) => ({ ...prev, [name]: prev[name] ?? makeDefaultProject(name) }));
          setCurrentProject(name);
          setBrainSources((prev) => {
            if (prev.length >= MAX_BRAIN_NODES || prev.some((s) => s.category === 'project' && s.name.toLowerCase() === name.toLowerCase())) {
              return prev;
            }
            const nextNode: BrainSourceNode = {
              id: `src-proj-${name}-${Date.now()}`,
              name,
              category: 'project',
              pathOrRef: `Projects/${name}`,
              summary: 'Progetto collegato automaticamente alla rete neurale.',
              enabled: true,
              readOnly: false,
              addedAt: new Date().toISOString(),
            };
            pulseNodes([nextNode.id]);
            return [...prev, nextNode];
          });
          appendMessage('SYSTEM', `Created & linked project "${name}" into neural network.`, { toolCall: 'create_project' });
          return { status: 'ok', project: name };
        }
        case 'switch_project': {
          const name = sanitizeProjectName(String(call.args.name || 'default'));
          setProjects((prev) => ({ ...prev, [name]: prev[name] ?? makeDefaultProject(name) }));
          setCurrentProject(name);
          appendMessage('SYSTEM', `Switched to project "${name}".`, { toolCall: 'switch_project' });
          return { status: 'ok', project: name };
        }
        case 'list_projects': {
          const list = Object.keys(projects);
          appendMessage('SYSTEM', `Projects: ${list.join(', ')}`, { toolCall: 'list_projects' });
          return { projects: list };
        }
        case 'create_directory':
          appendMessage('SYSTEM', `Folder created: ${String(call.args.path || '')}`, { toolCall: 'create_directory' });
          return { status: 'ok' };
        case 'write_file': {
          const filePath = String(call.args.path || 'note.txt');
          const content = String(call.args.content || '');
          setProjects((prev) => {
            const proj = prev[currentProject] ?? makeDefaultProject(currentProject);
            const nextFiles = [
              ...proj.files.filter((f) => f.path !== filePath),
              { path: filePath, content, updatedAt: new Date().toISOString() },
            ];
            return { ...prev, [currentProject]: { ...proj, files: nextFiles } };
          });
          appendMessage('SYSTEM', `Saved file "${filePath}" in ${currentProject}.`, { toolCall: 'write_file' });
          return { status: 'ok', path: filePath };
        }
        case 'read_directory': {
          const files = (projects[currentProject]?.files || []).map((f) => f.path);
          return { files };
        }
        case 'read_file': {
          const filePath = String(call.args.path || '');
          const found = (projects[currentProject]?.files || []).find((f) => f.path === filePath);
          return found ? { content: found.content } : { error: 'File not found' };
        }
        case 'list_smart_devices':
          setShowKasaWindow(true);
          bringToFront('kasa');
          return { devices: kasaDevices };
        case 'control_light': {
          const target = String(call.args.target || '').toLowerCase();
          const action = String(call.args.action || 'set').toLowerCase();
          const bri = typeof call.args.brightness === 'number' ? clampBrightness(call.args.brightness) : undefined;
          const colorName = typeof call.args.color === 'string' ? colorNameToHsv(call.args.color) : null;
          setShowKasaWindow(true);
          bringToFront('kasa');
          setKasaDevices((prev) =>
            prev.map((d) => {
              const matches =
                d.ip.toLowerCase() === target ||
                d.alias.toLowerCase().includes(target) ||
                target === 'all';
              if (!matches) return d;
              return {
                ...d,
                is_on: action === 'turn_off' ? false : true,
                brightness: bri ?? d.brightness,
                hsv: colorName ? { ...d.hsv, ...colorName } : d.hsv,
              };
            })
          );
          appendMessage('SYSTEM', `Updated smart light "${String(call.args.target)}".`, { toolCall: 'control_light' });
          return { status: 'ok' };
        }
        case 'discover_printers':
          setShowPrinterWindow(true);
          bringToFront('printer');
          return { printers };
        case 'print_stl': {
          const targetPrinter = String(call.args.printer || printers[0]?.name || 'Creality K1');
          startPrintPipeline(targetPrinter);
          return { status: 'slicing_started', printer: targetPrinter };
        }
        case 'book_appointment': {
          const title = String(call.args.title || 'Nuovo appuntamento').trim();
          const date = String(call.args.date || new Date().toISOString().slice(0, 10));
          const time = String(call.args.time || '10:00');
          const durationMin = Math.max(5, Number(call.args.durationMin) || 30);
          const notes = typeof call.args.notes === 'string' ? call.args.notes : undefined;
          const conflict = hasAppointmentConflict({ date, time, durationMin }, appointments);
          const nextApt: Appointment = {
            id: `apt-${Date.now()}`,
            title,
            date,
            time,
            durationMin,
            notes,
            status: 'scheduled',
            createdAt: new Date().toISOString(),
          };
          setAppointments((prev) => [...prev, nextApt]);
          setShowAgendaWindow(true);
          bringToFront('agenda');
          appendMessage(
            'SYSTEM',
            conflict
              ? `Appuntamento "${title}" salvato con conflitto su "${conflict.title}".`
              : `Appuntamento "${title}" prenotato per il ${date} alle ${time}.`,
            { toolCall: 'book_appointment' }
          );
          return { status: 'booked', appointment: nextApt, conflictWith: conflict?.title ?? null };
        }
        case 'list_appointments': {
          setShowAgendaWindow(true);
          bringToFront('agenda');
          const briefing = formatAppointmentBriefing(getNextAppointment(appointments));
          return { briefing, appointments };
        }
        case 'generate_business_report': {
          setShowReportsWindow(true);
          bringToFront('reports');
          pulseNodes(brainSources.filter((s) => s.enabled).map((s) => s.id));
          return { report: executiveReport };
        }
        case 'add_business_task': {
          const title = String(call.args.title || '').trim();
          if (!title) return { error: 'Titolo attività mancante' };
          const rawPrio = String(call.args.priority || 'medium').toLowerCase();
          const priority: TaskPriority =
            rawPrio === 'high' || rawPrio === 'low' ? rawPrio : 'medium';
          const task: BusinessTask = {
            id: `tsk-${Date.now()}`,
            title,
            priority,
            done: false,
            createdAt: new Date().toISOString(),
          };
          setBusinessTasks((prev) => [task, ...prev]);
          setShowReportsWindow(true);
          bringToFront('reports');
          appendMessage('SYSTEM', `Attività aggiunta: "${title}" (${priority}).`, {
            toolCall: 'add_business_task',
          });
          return { status: 'ok', task };
        }
        case 'trigger_phone_call': {
          const reason = String(call.args.reason || 'Escalation richiesta da J.A.R.V.I.S.');
          const urgency = call.args.urgency === 'normal' ? 'normal' : 'urgent';
          const event = await launchPhoneCall(reason, urgency);
          return {
            status: event.mode === 'twilio' ? 'twilio_call_queued' : 'in_app_alert_triggered',
            mode: event.mode ?? 'in_app_fallback',
            call: event,
          };
        }
        case 'read_authorized_source': {
          const query = String(call.args.query || '');
          const matches = searchAuthorizedSources(brainSources, query);
          pulseNodes(matches.map((m) => m.id));
          setShowSourcesWindow(true);
          bringToFront('sources');
          if (matches[0]) setSelectedSourceId(matches[0].id);
          return {
            matches: matches.map((m) => ({
              name: m.name,
              category: m.category,
              pathOrRef: m.pathOrRef,
              readOnly: m.readOnly,
              fileCount: Array.isArray(m.files) ? m.files.length : undefined,
              content:
                Array.isArray(m.files) && m.files.length > 0
                  ? searchFoldersForPrompt([m], query, 3500)
                  : (m.content || m.summary || '').slice(0, 1500),
            })),
          };
        }
        case 'save_user_fact': {
          const title = String(call.args.title || 'Nota rapida').trim();
          const content = String(call.args.content || '').trim();
          if (!content) return { error: 'Contenuto nota mancante' };
          const rawCat = String(call.args.category || 'business').toLowerCase();
          const category: FactCategory =
            rawCat === 'personale' ||
            rawCat === 'clienti' ||
            rawCat === 'processi' ||
            rawCat === 'preferenze'
              ? rawCat
              : 'business';
          const fact: KnowledgeFact = {
            id: `fact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            category,
            title,
            content,
            createdAt: new Date().toISOString(),
          };
          setKnowledgeFacts((prev) => [fact, ...prev]);
          appendMessage('SYSTEM', `Ho memorizzato "${title}" in Cosa sa J.A.R.V.I.S.`, {
            toolCall: 'save_user_fact',
          });
          return { status: 'saved', fact };
        }
        case 'update_user_profile': {
          const field = String(call.args.field || '').trim() as ProfileFieldKey;
          const value = String(call.args.value || '').trim();
          const allowedFields: Set<string> = new Set(Object.keys(DEFAULT_USER_PROFILE));
          if (!allowedFields.has(field) || !value) {
            return { error: 'Campo profilo non valido o vuoto' };
          }
          setUserProfile((prev) => normalizeUserProfile({ ...prev, [field]: value }));
          appendMessage('SYSTEM', `Profilo aggiornato (${field}).`, {
            toolCall: 'update_user_profile',
          });
          return { status: 'updated', field, value };
        }
        case 'list_missing_info': {
          setKnowledgeTab('missing');
          setShowKnowledgeWindow(true);
          bringToFront('knowledge');
          return {
            completenessPercent: knowledgeGapReport.completenessPercent,
            missingCount: knowledgeGapReport.missingItems.length,
            topMissing: knowledgeGapReport.missingItems.slice(0, 5).map((m) => ({
              label: m.label,
              priority: m.priority,
              question: m.question,
              whyItMatters: m.whyItMatters,
            })),
          };
        }
        default:
          return { error: `Unknown tool: ${call.name}` };
      }
    },
    [
      appendMessage,
      appointments,
      askConfirmation,
      brainSources,
      bringToFront,
      currentProject,
      executiveReport,
      kasaDevices,
      knowledgeGapReport,
      launchPhoneCall,
      printers,
      projects,
      pulseNodes,
      runCadRequest,
      runWebAgent,
      startPrintPipeline,
    ]
  );

  const appendStreamingTranscript = useCallback((sender: 'USER' | 'ADA', chunk: string) => {
    if (!chunk) return;
    if (liveTurnSenderRef.current !== sender || !liveTurnMsgIdRef.current) {
      const id = `live-${sender}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      liveTurnSenderRef.current = sender;
      liveTurnMsgIdRef.current = id;
      setMessages((prev) => [
        ...prev,
        {
          id,
          sender,
          text: appendTranscriptChunk('', chunk),
          time: formatClockTime(),
        },
      ]);
      return;
    }

    const activeId = liveTurnMsgIdRef.current;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === activeId ? { ...m, text: appendTranscriptChunk(m.text, chunk) } : m
      )
    );
  }, []);

  const resetLiveTurn = useCallback(() => {
    liveTurnSenderRef.current = null;
    liveTurnMsgIdRef.current = null;
  }, []);

  const sendCommandRef = useRef<((text: string, options?: { speakReply?: boolean }) => Promise<void>) | null>(null);

  // Live voice hook (fixed Gemini Live WS + automatic Italian SpeechRecognition fallback)
  const liveVoice = useLiveVoice({
    enabled: isConnected && !isMuted,
    micDeviceId: selectedMicId,
    voiceName: selectedLiveVoice,
    onUserTranscript: (text) => appendStreamingTranscript('USER', text),
    onAdaTranscript: (text) => appendStreamingTranscript('ADA', text),
    onTurnComplete: resetLiveTurn,
    onFinalSpeechCommand: (text) => {
      void sendCommandRef.current?.(text, { speakReply: true });
    },
    onDevicesUpdated: refreshMediaDevices,
    onToolCall: (call) => executeToolCall(call),
    onError: (msg) => {
      setMicBannerError(msg);
      appendMessage('SYSTEM', msg, { error: true });
      setIsMuted(true);
    },
  });

  // Hand Gesture Tracking with MediaPipe HandLandmarker (uses /hand_landmarker.task)
  useEffect(() => {
    if (!isVideoOn) {
      setFps(0);
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let frameCounter = 0;
    let lastFpsStamp = performance.now();

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: selectedWebcamId ? { deviceId: { exact: selectedWebcamId } } : { width: 320, height: 180 },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        if (isHandTrackingEnabled && !handLandmarkerRef.current) {
          const vision = await FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
          );
          handLandmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: '/hand_landmarker.task' },
            runningMode: 'VIDEO',
            numHands: 1,
          });
        }

        const loop = (now: number) => {
          if (cancelled) return;
          frameCounter += 1;
          if (now - lastFpsStamp >= 1000) {
            setFps(frameCounter);
            frameCounter = 0;
            lastFpsStamp = now;
          }

          const video = videoRef.current;
          const canvas = handCanvasRef.current;
          if (video && canvas && video.readyState >= 2) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.save();
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              if (settings.camera_flipped) {
                ctx.translate(canvas.width, 0);
                ctx.scale(-1, 1);
              }
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              ctx.restore();

              if (isHandTrackingEnabled && handLandmarkerRef.current) {
                const res = handLandmarkerRef.current.detectForVideo(video, now);
                const hand = res.landmarks?.[0];
                if (hand && hand[8] && hand[4]) {
                  const idx = hand[8];
                  const thumb = hand[4];
                  const nx = settings.camera_flipped ? 1 - idx.x : idx.x;
                  const sens = settings.cursor_sensitivity;
                  const cx = Math.max(0, Math.min(window.innerWidth, (nx - 0.5) * sens * window.innerWidth + window.innerWidth / 2));
                  const cy = Math.max(0, Math.min(window.innerHeight, (idx.y - 0.5) * sens * window.innerHeight + window.innerHeight / 2));
                  setCursorPos({ x: cx, y: cy });
                  const pinchDist = Math.hypot(idx.x - thumb.x, idx.y - thumb.y);
                  setIsPinching(pinchDist < 0.055);

                  ctx.fillStyle = '#22d3ee';
                  for (const pt of hand) {
                    const px = (settings.camera_flipped ? 1 - pt.x : pt.x) * canvas.width;
                    const py = pt.y * canvas.height;
                    ctx.beginPath();
                    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
                    ctx.fill();
                  }
                }
              }
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch (err) {
        appendMessage('SYSTEM', `Camera error: ${(err as Error)?.message || 'Unavailable'}`, { error: true });
        setIsVideoOn(false);
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [isVideoOn, isHandTrackingEnabled, selectedWebcamId, settings.camera_flipped, settings.cursor_sensitivity, appendMessage]);

  const showFloatingReply = useCallback((text: string, isError = false) => {
    if (replyPillTimerRef.current) window.clearTimeout(replyPillTimerRef.current);
    setReplyPill({ text, isError });
    replyPillTimerRef.current = window.setTimeout(() => {
      setReplyPill(null);
    }, isError ? 9000 : 12000);
  }, []);

  // Send command (shared by typed chat & browser SpeechRecognition fallback)
  const sendCommandText = useCallback(
    async (rawText: string, options?: { speakReply?: boolean }) => {
      const clean = rawText.trim();
      if (!clean || isChatBusy || !isConnected) return;
      resetLiveTurn();
      appendMessage('USER', clean);
      setIsChatBusy(true);

      const requestContext = {
        project: currentProject,
        lights: kasaDevices.map((d) => ({ alias: d.alias, ip: d.ip, is_on: d.is_on, brightness: d.brightness })),
        printers: printers.map((p) => ({ name: p.name, host: p.host, state: p.status.state })),
        cadName: activeProject.cadSpec?.name || null,
        authorizedSources: buildBrainContextSummary(brainSources),
        relevantFolderContext: searchFoldersForPrompt(brainSources, clean, 14000),
        appointments: appointments.slice(0, 12),
        businessTasks: businessTasks.slice(0, 15),
        userPhoneConfigured: Boolean(userPhoneNumber.trim()),
        profilePromptContext,
        knowledgeCompleteness: knowledgeGapReport.completenessPercent,
        missingInfo: knowledgeGapReport.missingItems.slice(0, 5).map((m) => ({
          label: m.label,
          priority: m.priority,
          question: m.question,
        })),
      };

      const executedAll: ExecutedToolResult[] = [];
      let finalText = '';

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: messages.slice(-8).map((m) => ({ sender: m.sender, text: m.text })),
            context: requestContext,
          }),
        });
        let data = (await res.json()) as {
          interactionId?: string | null;
          text?: string;
          toolCalls?: PendingToolExecution[];
          error?: string;
        };
        if (!res.ok || data.error) {
          throw new Error(data.error || `Server error (${res.status})`);
        }

        const collectedText: string[] = [];
        if (data.text?.trim()) collectedText.push(data.text.trim());

        // Autonomous multi-step tool loop: execute every requested tool and feed results back to Gemini
        let currentInteractionId = data.interactionId || null;
        let pendingCalls = Array.isArray(data.toolCalls) ? data.toolCalls : [];
        let stepsLeft = 3;

        while (pendingCalls.length > 0 && stepsLeft > 0) {
          stepsLeft -= 1;
          const stepResults: ExecutedToolResult[] = [];
          for (const tc of pendingCalls) {
            const toolResult = await executeToolCall(tc);
            const record: ExecutedToolResult = {
              id: tc.id,
              name: tc.name,
              args: tc.args,
              result: toolResult,
            };
            stepResults.push(record);
            executedAll.push(record);
          }

          if (!currentInteractionId) break;

          try {
            const contRes = await fetch('/api/chat/continue', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                previousInteractionId: currentInteractionId,
                toolResults: stepResults.map((r) => ({
                  id: r.id,
                  name: r.name,
                  result: r.result,
                })),
                context: {
                  profilePromptContext,
                  relevantFolderContext: requestContext.relevantFolderContext,
                },
              }),
            });
            const contData = (await contRes.json()) as {
              interactionId?: string | null;
              text?: string;
              toolCalls?: PendingToolExecution[];
              error?: string;
            };
            if (!contRes.ok || contData.error) {
              break;
            }
            data = contData;
            currentInteractionId = contData.interactionId || null;
            if (contData.text?.trim()) collectedText.push(contData.text.trim());
            pendingCalls = Array.isArray(contData.toolCalls) ? contData.toolCalls : [];
          } catch {
            break;
          }
        }

        finalText = collectedText.join('\n').trim();
        if (!finalText && executedAll.length > 0) {
          finalText = formatToolResultsFallback(executedAll);
        }
        if (!finalText) {
          finalText = 'Ricevuto, signore. Non ho ricevuto testo dal modello: prova a riformulare brevemente la richiesta.';
        }

        appendMessage('ADA', finalText);
        speakText(finalText, Boolean(options?.speakReply));
        if (!showChatDrawer) {
          showFloatingReply(finalText, false);
        }
      } catch (err) {
        const errMsg = (err as Error)?.message || 'Impossibile raggiungere il server di J.A.R.V.I.S.';
        appendMessage('SYSTEM', errMsg, { error: true });
        if (!showChatDrawer) {
          showFloatingReply(errMsg, true);
        }
      } finally {
        setIsChatBusy(false);
      }
    },
    [
      activeProject.cadSpec?.name,
      appendMessage,
      appointments,
      brainSources,
      businessTasks,
      currentProject,
      executeToolCall,
      isChatBusy,
      isConnected,
      kasaDevices,
      knowledgeGapReport.completenessPercent,
      knowledgeGapReport.missingItems,
      messages,
      printers,
      profilePromptContext,
      resetLiveTurn,
      showChatDrawer,
      showFloatingReply,
      speakText,
      userPhoneNumber,
    ]
  );

  useEffect(() => {
    sendCommandRef.current = sendCommandText;
  }, [sendCommandText]);

  const handleSendCommand = () => {
    const clean = inputValue.trim();
    if (!clean) return;
    setInputValue('');
    void sendCommandText(clean);
  };

  // Memory save & download
  const handleSaveMemory = (filename: string) => {
    const content = formatMemoryTranscript(messages, currentProject);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename.replace(/\.txt$/i, '')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setShowMemoryPrompt(false);
    appendMessage('SYSTEM', `Memory "${filename}.txt" downloaded and archived.`);
  };

  const handleResetSession = () => {
    setMessages([
      {
        id: `reset-${Date.now()}`,
        sender: 'ADA',
        text: 'Conversazione azzerata, signore. Dimmi pure da cosa ripartiamo.',
        time: formatClockTime(),
      },
    ]);
    setShowMemoryPrompt(false);
  };

  const updateSettings = (patch: Partial<AdaSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (patch.face_auth_enabled === true) {
      setIsLocked(true);
    }
  };

  const togglePermission = (toolId: ToolId) => {
    setSettings((prev) => ({
      ...prev,
      tool_permissions: {
        ...prev.tool_permissions,
        [toolId]: !prev.tool_permissions[toolId],
      },
    }));
  };

  const lastUserMessage = [...messages].reverse().find((m) => m.sender === 'USER')?.text || '';
  const lastAdaMessage = [...messages].reverse().find((m) => m.sender === 'ADA')?.text || '';
  const toggleChatDrawer = useCallback(() => {
    setShowChatDrawer((prev) => !prev);
  }, []);

  return (
    <div
      data-selected-os={selectedOS ?? ''}
      className="h-screen w-screen bg-white text-slate-900 font-mono overflow-hidden flex flex-col relative selection:bg-sky-100 selection:text-slate-900"
    >
      <ClickRippleLayer />
      {showLanding && !isOnboardingComplete(onboarding) && (
        <LandingPage
          onAccess={() => setShowLanding(false)}
          onSelectOS={(os) => {
            setSelectedOS(os);
            setShowLanding(false);
          }}
        />
      )}
      {!showLanding && !isOnboardingComplete(onboarding) && (
        <OnboardingWizard
          initialConfig={onboarding}
          onComplete={(cfg, token) => {
            setOnboarding(cfg);
            if (token) setSessionToken(token);
            const projSlug = sanitizeProjectName(cfg.workspaceName);
            setProjects((prev) => ({
              ...prev,
              [projSlug]: prev[projSlug] ?? makeDefaultProject(cfg.workspaceName),
            }));
            setCurrentProject(projSlug);
            setUserProfile((prev) => ({
              ...prev,
              preferredName: cfg.preferredAddress || 'signore',
              companyName: cfg.workspaceName,
              cityTimezone: cfg.cityTimezone,
              email: cfg.email,
              role: prev.role || cfg.ownerName,
            }));
            if (cfg.phoneNumber) {
              setUserPhoneNumber(cfg.phoneNumber);
            }
            setMessages([
              {
                id: `boot-${Date.now()}`,
                sender: 'ADA',
                text: `Buongiorno, ${cfg.preferredAddress || 'signore'}. Ho inizializzato il workspace "${cfg.workspaceName}" completamente pulito. Quando vuoi puoi collegare le tue cartelle nelle Fonti oppure dirmi da dove iniziare.`,
                time: formatClockTime(),
              },
            ]);
          }}
        />
      )}
      {isLocked && isOnboardingComplete(onboarding) && <AuthLock onUnlocked={() => setIsLocked(false)} />}

      {/* Hand Gesture Cursor */}
      {isVideoOn && isHandTrackingEnabled && (
        <div
          className={`fixed w-6 h-6 border-2 rounded-full pointer-events-none z-[140] transition-transform duration-75 ${
            isPinching ? 'bg-sky-500 border-sky-600 scale-75' : 'border-sky-600'
          }`}
          style={{ left: cursorPos.x, top: cursorPos.y, transform: 'translate(-50%, -50%)' }}
        >
          <div className="absolute top-1/2 left-1/2 w-1 h-1 bg-slate-900 rounded-full -translate-x-1/2 -translate-y-1/2" />
        </div>
      )}

      {/* Top Header Bar (pure white, no backdrop-blur over WebGL) */}
      <header className="z-50 flex items-center justify-between px-3 py-2 border-b border-slate-200 bg-white select-none shrink-0 gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <h1 className="text-base sm:text-xl font-bold tracking-[0.16em] sm:tracking-[0.2em] text-slate-900 shrink-0">
            J.A.R.V.I.S
          </h1>
          {isVideoOn && (
            <span className="text-[10px] text-emerald-700 border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 rounded shrink-0">
              FPS: {fps}
            </span>
          )}
        </div>

        {/* Center Mic Audio Waveform */}
        <div className="hidden sm:flex flex-1 justify-end sm:justify-center mx-2 overflow-hidden">
          <TopAudioBar audioData={liveVoice.micBars} />
        </div>
      </header>

      {/* Main Pure White Workspace with ENORMOUS Full-Bleed 3D Brain */}
      <main className="flex-1 relative z-10 overflow-hidden bg-white">
        {/* Full-Viewport Enormous Anatomical 3D Brain Core */}
        <div
          id="visualizer"
          className="absolute inset-0 z-0 bg-white overflow-hidden pointer-events-auto"
        >
          <NeuralBrain3D
            sources={brainSources}
            activeNodeIds={activeNodeIds}
            audioData={liveVoice.isSpeaking ? liveVoice.aiBars : liveVoice.micBars}
            isListening={isConnected && !isMuted}
            isSpeaking={liveVoice.isSpeaking}
            isThinking={isChatBusy}
            intensity={liveVoice.intensity}
            onSelectNode={(node) => {
              setSelectedSourceId(node.id);
              pulseNodes([node.id]);
              setShowSourcesWindow(true);
              bringToFront('sources');
            }}
          />
        </div>

        {/* Camera Feed PiP */}
        {isVideoOn && (
          <div className="fixed bottom-20 left-4 z-40 border border-slate-300 rounded-xl overflow-hidden shadow-lg w-56 sm:w-72 aspect-video bg-white">
            <video ref={videoRef} autoPlay muted playsInline className="hidden" />
            <div className="absolute top-1.5 left-1.5 text-[10px] text-slate-900 bg-white/90 px-2 py-0.5 rounded border border-slate-200 z-10 font-bold tracking-wider">
              CAM_01 {isHandTrackingEnabled ? '• HAND' : ''}
            </div>
            <canvas ref={handCanvasRef} width={320} height={180} className="w-full h-full object-cover" />
          </div>
        )}

        {/* Collapsible Side Drawer for Live Subtitles & Command Console */}
        <AssistantDrawer
          open={showChatDrawer}
          messages={messages}
          inputValue={inputValue}
          setInputValue={setInputValue}
          onSend={handleSendCommand}
          isBusy={isChatBusy}
          subtitlesEnabled={subtitlesEnabled}
          onToggleSubtitles={() => setSubtitlesEnabled((v) => !v)}
          userSubtitle={liveVoice.interimTranscript || lastUserMessage}
          adaSubtitle={lastAdaMessage}
          isListening={isConnected && !isMuted}
          isSpeaking={liveVoice.isSpeaking}
          ttsEnabled={ttsEnabled}
          onToggleTts={() => setTtsEnabled((v) => !v)}
          onToggleOpen={toggleChatDrawer}
          missingInfoCount={knowledgeGapReport.missingItems.length}
          nextMissingQuestion={knowledgeGapReport.nextQuestion}
          onOpenKnowledge={() => {
            setKnowledgeTab('missing');
            setShowKnowledgeWindow(true);
            bringToFront('knowledge');
            setShowChatDrawer(false);
          }}
        />

        {/* Draggable Modular Windows */}
        {!isMinimizedHud && showCadWindow && (
          <CadWindow
            spec={activeProject.cadSpec || DEFAULT_CAD_SPEC}
            isGenerating={cadGenerating}
            thoughts={cadThoughts}
            error={cadError}
            retryInfo={cadRetryInfo}
            position={positions.cad}
            width={Math.min(460, viewport.w - 24)}
            height={Math.min(420, viewport.h - 140)}
            zIndex={getZIndex('cad')}
            onMouseDown={(e) => startDrag(e, 'cad')}
            onClose={() => setShowCadWindow(false)}
            onGenerate={(p) => void runCadRequest('generate', p)}
            onIterate={(p) => void runCadRequest('iterate', p)}
            onSendToPrinter={(spec) => startPrintPipeline(printers[0]?.name || 'Creality K1', spec)}
          />
        )}

        {!isMinimizedHud && showBrowserWindow && (
          <BrowserWindow
            state={browserState}
            position={positions.browser}
            width={Math.min(500, viewport.w - 24)}
            height={Math.min(410, viewport.h - 140)}
            zIndex={getZIndex('browser')}
            onMouseDown={(e) => startDrag(e, 'browser')}
            onClose={() => setShowBrowserWindow(false)}
            onSubmitPrompt={(p) => void runWebAgent(p)}
          />
        )}

        {!isMinimizedHud && showKasaWindow && (
          <KasaWindow
            devices={kasaDevices}
            position={positions.kasa}
            zIndex={getZIndex('kasa')}
            isDragging={activeDragElement === 'kasa'}
            onMouseDown={(e) => startDrag(e, 'kasa')}
            onClose={() => setShowKasaWindow(false)}
            onToggleDevice={(ip) =>
              setKasaDevices((prev) => prev.map((d) => (d.ip === ip ? { ...d, is_on: !d.is_on } : d)))
            }
            onChangeBrightness={(ip, val) =>
              setKasaDevices((prev) =>
                prev.map((d) => (d.ip === ip ? { ...d, brightness: clampBrightness(val) } : d))
              )
            }
            onChangeColor={(ip, hue) =>
              setKasaDevices((prev) =>
                prev.map((d) => (d.ip === ip ? { ...d, hsv: { ...d.hsv, h: clampHue(hue) } } : d))
              )
            }
            onRediscover={() => appendMessage('SYSTEM', `Smart Home bridge synced: ${kasaDevices.length} devices.`)}
          />
        )}

        {!isMinimizedHud && showPrinterWindow && (
          <PrinterWindow
            printers={printers}
            slicingProgress={slicingProgress}
            activeCadName={(activeProject.cadSpec || DEFAULT_CAD_SPEC).name}
            position={positions.printer}
            zIndex={getZIndex('printer')}
            onMouseDown={(e) => startDrag(e, 'printer')}
            onClose={() => setShowPrinterWindow(false)}
            onAddPrinter={(name, host) => {
              setPrinters((prev) => [
                ...prev,
                {
                  name,
                  host,
                  port: 7125,
                  printer_type: 'moonraker',
                  camera_url: null,
                  status: {
                    state: 'idle',
                    progress_percent: 0,
                    temperatures: {
                      hotend: { current: 24, target: 0 },
                      bed: { current: 22, target: 0 },
                    },
                  },
                },
              ]);
              appendMessage('SYSTEM', `Added 3D printer "${name}" (${host}).`);
            }}
            onDiscover={() => appendMessage('SYSTEM', `Discovered ${printers.length} configured 3D printers.`)}
            onStartPrint={(printerName) => startPrintPipeline(printerName)}
          />
        )}

        {!isMinimizedHud && showSourcesWindow && (
          <BrainSourcesWindow
            sources={brainSources}
            selectedSourceId={selectedSourceId}
            position={positions.sources}
            width={Math.min(430, viewport.w - 20)}
            height={Math.min(540, viewport.h - 140)}
            zIndex={getZIndex('sources')}
            onMouseDown={(e) => startDrag(e, 'sources')}
            onClose={() => setShowSourcesWindow(false)}
            onAddSource={(node) => {
              setBrainSources((prev) => [node, ...prev]);
              setSelectedSourceId(node.id);
              pulseNodes([node.id]);
              appendMessage('SYSTEM', `Fonte autorizzata aggiunta: "${node.name}" (${node.category}).`);
            }}
            onUpsertSource={(node) => {
              setBrainSources((prev) => {
                const exists = prev.some(
                  (s) => s.id === node.id || (s.category === 'folder' && s.name.toLowerCase() === node.name.toLowerCase())
                );
                if (exists) {
                  return prev.map((s) =>
                    s.id === node.id || (s.category === 'folder' && s.name.toLowerCase() === node.name.toLowerCase())
                      ? { ...node, id: s.id }
                      : s
                  );
                }
                return [node, ...prev];
              });
              setSelectedSourceId(node.id);
              pulseNodes([node.id]);
              const count = node.files?.length ?? 0;
              appendMessage(
                'SYSTEM',
                count > 0
                  ? `Cartella "${node.name}" letta e collegata (${node.files?.filter((f) => f.status === 'read').length ?? 0}/${count} file di testo acquisiti).`
                  : `Fonte autorizzata aggiornata: "${node.name}".`
              );
            }}
            onToggleSource={(id) =>
              setBrainSources((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)))
            }
            onToggleReadOnly={(id) =>
              setBrainSources((prev) =>
                prev.map((s) => (s.id === id ? { ...s, readOnly: !s.readOnly } : s))
              )
            }
            onDeleteSource={(id) =>
              setBrainSources((prev) => prev.filter((s) => s.id !== id))
            }
            onPulseNode={(id) => {
              setSelectedSourceId(id);
              pulseNodes([id]);
            }}
          />
        )}

        {!isMinimizedHud && showAgendaWindow && (
          <AgendaWindow
            appointments={appointments}
            position={positions.agenda}
            width={Math.min(380, viewport.w - 20)}
            height={Math.min(430, viewport.h - 140)}
            zIndex={getZIndex('agenda')}
            onMouseDown={(e) => startDrag(e, 'agenda')}
            onClose={() => setShowAgendaWindow(false)}
            onAddAppointment={(apt) => {
              const created: Appointment = {
                ...apt,
                id: `apt-${Date.now()}`,
                status: 'scheduled',
                createdAt: new Date().toISOString(),
              };
              setAppointments((prev) => [...prev, created]);
              appendMessage('SYSTEM', `Prenotato "${created.title}" per il ${created.date} alle ${created.time}.`);
            }}
            onToggleStatus={(id) =>
              setAppointments((prev) =>
                prev.map((a) =>
                  a.id === id ? { ...a, status: a.status === 'done' ? 'scheduled' : 'done' } : a
                )
              )
            }
            onDeleteAppointment={(id) =>
              setAppointments((prev) => prev.filter((a) => a.id !== id))
            }
          />
        )}

        {!isMinimizedHud && showReportsWindow && (
          <ReportWindow
            report={executiveReport}
            tasks={businessTasks}
            callLogs={callLogs}
            phoneNumber={userPhoneNumber}
            phoneBridgeStatus={phoneBridgeStatus}
            phoneCallFeedback={phoneCallFeedback}
            isCalling={isCallingPhone}
            position={positions.reports}
            width={Math.min(400, viewport.w - 20)}
            height={Math.min(500, viewport.h - 140)}
            zIndex={getZIndex('reports')}
            onMouseDown={(e) => startDrag(e, 'reports')}
            onClose={() => setShowReportsWindow(false)}
            onChangePhoneNumber={setUserPhoneNumber}
            onTestCall={() => {
              void launchPhoneCall(
                `Briefing richiesto: ${executiveReport.tasks.open} attività aperte. ${executiveReport.appointments.nextBriefing}`,
                'urgent'
              );
            }}
            onAddTask={(title, priority) =>
              setBusinessTasks((prev) => [
                { id: `tsk-${Date.now()}`, title, priority, done: false, createdAt: new Date().toISOString() },
                ...prev,
              ])
            }
            onToggleTask={(id) =>
              setBusinessTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)))
            }
            onDeleteTask={(id) =>
              setBusinessTasks((prev) => prev.filter((t) => t.id !== id))
            }
          />
        )}

        {!isMinimizedHud && showKnowledgeWindow && (
          <KnowledgeWindow
            profile={userProfile}
            facts={knowledgeFacts}
            gapReport={knowledgeGapReport}
            phoneNumber={userPhoneNumber}
            activeTab={knowledgeTab}
            onChangeTab={setKnowledgeTab}
            position={positions.knowledge}
            width={Math.min(410, viewport.w - 20)}
            height={Math.min(540, viewport.h - 140)}
            zIndex={getZIndex('knowledge')}
            onMouseDown={(e) => startDrag(e, 'knowledge')}
            onClose={() => setShowKnowledgeWindow(false)}
            onUpdateProfileField={(field, value) =>
              setUserProfile((prev) => normalizeUserProfile({ ...prev, [field]: value }))
            }
            onUpdatePhoneNumber={setUserPhoneNumber}
            onAddFact={({ category, title, content }) => {
              const fact: KnowledgeFact = {
                id: `fact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                category,
                title,
                content,
                createdAt: new Date().toISOString(),
              };
              setKnowledgeFacts((prev) => [fact, ...prev]);
              appendMessage('SYSTEM', `Nuova nota memorizzata: "${title}".`);
            }}
            onDeleteFact={(id) =>
              setKnowledgeFacts((prev) => prev.filter((f) => f.id !== id))
            }
            onOpenSources={() => {
              setShowSourcesWindow(true);
              bringToFront('sources');
            }}
            onOpenReports={() => {
              setShowReportsWindow(true);
              bringToFront('reports');
              setShowChatDrawer(false);
            }}
          />
        )}

        {/* Floating Live Microphone Feedback Pill (always visible above dock when active or on error) */}
        {(isConnected && !isMuted) || micBannerError ? (
          <div
            data-testid="jarvis-mic-status"
            className={`fixed left-1/2 -translate-x-1/2 z-[62] max-w-[min(460px,calc(100vw-24px))] px-3.5 py-2 rounded-2xl border shadow-[0_8px_28px_rgba(15,23,42,0.10)] flex items-center gap-2.5 text-xs pointer-events-auto ${
              micBannerError
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-white border-sky-200 text-slate-800'
            }`}
            style={{ bottom: 138 }}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                micBannerError
                  ? 'bg-red-500'
                  : liveVoice.status === 'connecting'
                    ? 'bg-amber-400 animate-pulse'
                    : liveVoice.status === 'live'
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-sky-500 animate-pulse'
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[11px] leading-tight truncate">
                {micBannerError ||
                  (isChatBusy
                    ? 'J.A.R.V.I.S sta analizzando ed eseguendo…'
                    : liveVoice.statusMessage || 'Microfono attivo')}
              </div>
              {!micBannerError && liveVoice.interimTranscript && (
                <div className="text-[11px] text-slate-600 truncate mt-0.5">
                  “{liveVoice.interimTranscript}”
                </div>
              )}
              {!micBannerError && !liveVoice.interimTranscript && !isChatBusy && replyPill?.text && (
                <div className="text-[11px] text-slate-700 line-clamp-2 mt-0.5">
                  {replyPill.text}
                </div>
              )}
            </div>
            {!micBannerError && (
              <div className="w-14 h-1.5 rounded-full bg-slate-100 overflow-hidden shrink-0" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-sky-500 transition-[width] duration-75"
                  style={{ width: `${Math.max(8, Math.round(liveVoice.micLevel * 100))}%` }}
                />
              </div>
            )}
            {micBannerError && (
              <button
                type="button"
                onClick={() => setMicBannerError(null)}
                aria-label="Chiudi avviso microfono"
                className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-red-200 hover:bg-red-100 cursor-pointer shrink-0"
              >
                OK
              </button>
            )}
          </div>
        ) : null}

        {/* Floating Reply Pill when Chat Drawer is closed */}
        {!showChatDrawer && !micBannerError && !(isConnected && !isMuted) && (isChatBusy || replyPill) && (
          <div
            data-testid="jarvis-reply-pill"
            className={`fixed left-1/2 -translate-x-1/2 z-[61] max-w-[min(520px,calc(100vw-24px))] px-4 py-2.5 rounded-2xl border shadow-[0_8px_28px_rgba(15,23,42,0.10)] flex items-start gap-2.5 text-xs pointer-events-auto ${
              replyPill?.isError
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-white border-sky-200 text-slate-800'
            }`}
            style={{ bottom: 138 }}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                replyPill?.isError
                  ? 'bg-red-500'
                  : isChatBusy
                    ? 'bg-sky-500 animate-pulse'
                    : 'bg-emerald-500'
              }`}
            />
            <div className="min-w-0 flex-1 leading-snug">
              {isChatBusy ? (
                <span className="text-[11px] font-semibold text-sky-800">
                  J.A.R.V.I.S sta analizzando ed eseguendo…
                </span>
              ) : (
                <span className="text-[11px] line-clamp-3">{replyPill?.text}</span>
              )}
            </div>
            {!isChatBusy && replyPill && (
              <button
                type="button"
                onClick={() => setReplyPill(null)}
                aria-label="Chiudi risposta"
                className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                OK
              </button>
            )}
          </div>
        )}

        {/* Bottom Tools Dock */}
        <ToolsModule
          isConnected={isConnected}
          isMuted={isMuted}
          isVideoOn={isVideoOn}
          isHandTrackingEnabled={isHandTrackingEnabled}
          showSettings={showSettings}
          showKasaWindow={showKasaWindow}
          showPrinterWindow={showPrinterWindow}
          showCadWindow={showCadWindow}
          showBrowserWindow={showBrowserWindow}
          showSourcesWindow={showSourcesWindow}
          showAgendaWindow={showAgendaWindow}
          showReportsWindow={showReportsWindow}
          showKnowledgeWindow={showKnowledgeWindow}
          missingCriticalCount={knowledgeGapReport.criticalMissingCount}
          subtitlesEnabled={showChatDrawer}
          isModularMode={isModularMode}
          activeDragElement={activeDragElement}
          position={positions.tools}
          zIndex={getZIndex('tools')}
          onMouseDown={(e) => startDrag(e, 'tools')}
          onTogglePower={() => {
            setIsConnected((v) => {
              const next = !v;
              if (!next) setIsMuted(true);
              appendMessage('SYSTEM', next ? 'J.A.R.V.I.S core powered ON.' : 'J.A.R.V.I.S core placed in STANDBY.');
              return next;
            });
          }}
          onToggleMute={() => {
            setMicBannerError(null);
            setIsMuted((v) => !v);
          }}
          onToggleVideo={() => setIsVideoOn((v) => !v)}
          onToggleSettings={() => setShowSettings((v) => !v)}
          onToggleHand={() => {
            setIsHandTrackingEnabled((v) => {
              const next = !v;
              if (next && !isVideoOn) setIsVideoOn(true);
              return next;
            });
          }}
          onToggleKasa={() => {
            setShowKasaWindow((v) => {
              const next = !v;
              if (next) {
                bringToFront('kasa');
                setShowChatDrawer(false);
              }
              return next;
            });
          }}
          onTogglePrinter={() => {
            setShowPrinterWindow((v) => {
              const next = !v;
              if (next) bringToFront('printer');
              return next;
            });
          }}
          onToggleCad={() => {
            setShowCadWindow((v) => {
              const next = !v;
              if (next) {
                bringToFront('cad');
                setShowChatDrawer(false);
              }
              return next;
            });
          }}
          onToggleBrowser={() => {
            setShowBrowserWindow((v) => {
              const next = !v;
              if (next) bringToFront('browser');
              return next;
            });
          }}
          onToggleSources={() => {
            setShowSourcesWindow((v) => {
              const next = !v;
              if (next) bringToFront('sources');
              return next;
            });
          }}
          onToggleKnowledge={() => {
            setShowKnowledgeWindow((v) => {
              const next = !v;
              if (next) {
                setKnowledgeTab('missing');
                bringToFront('knowledge');
              }
              return next;
            });
          }}
          onToggleAgenda={() => {
            setShowAgendaWindow((v) => {
              const next = !v;
              if (next) {
                bringToFront('agenda');
                setShowChatDrawer(false);
              }
              return next;
            });
          }}
          onToggleReports={() => {
            setShowReportsWindow((v) => {
              const next = !v;
              if (next) {
                bringToFront('reports');
                setShowChatDrawer(false);
              }
              return next;
            });
          }}
          onToggleSubtitles={toggleChatDrawer}
        />
      </main>

      {/* Settings Drawer */}
      {showSettings && (
        <SettingsWindow
          settings={settings}
          projects={Object.keys(projects)}
          currentProject={currentProject}
          isModularMode={isModularMode}
          micDevices={micDevices}
          speakerDevices={speakerDevices}
          webcamDevices={webcamDevices}
          selectedMicId={selectedMicId}
          selectedSpeakerId={selectedSpeakerId}
          selectedWebcamId={selectedWebcamId}
          selectedLiveVoice={selectedLiveVoice}
          onSelectLiveVoice={(voice) => {
            setSelectedLiveVoice(voice);
            localStorage.setItem('jarvisLiveVoice', voice);
            appendMessage('SYSTEM', `Voce Live impostata su "${voice}".`);
          }}
          onSelectMic={(id) => {
            setSelectedMicId(id);
            localStorage.setItem('selectedMicId', id);
          }}
          onSelectSpeaker={(id) => {
            setSelectedSpeakerId(id);
            localStorage.setItem('selectedSpeakerId', id);
          }}
          onSelectWebcam={(id) => {
            setSelectedWebcamId(id);
            localStorage.setItem('selectedWebcamId', id);
          }}
          onUpdateSettings={updateSettings}
          onTogglePermission={togglePermission}
          onToggleModularMode={() => setIsModularMode((v) => !v)}
          onCreateProject={(rawName) => {
            const name = sanitizeProjectName(rawName);
            setProjects((prev) => ({ ...prev, [name]: prev[name] ?? makeDefaultProject(name) }));
            setCurrentProject(name);
            setBrainSources((prev) => {
              if (prev.length >= MAX_BRAIN_NODES || prev.some((s) => s.category === 'project' && s.name.toLowerCase() === name.toLowerCase())) {
                return prev;
              }
              const nextNode: BrainSourceNode = {
                id: `src-proj-${name}-${Date.now()}`,
                name,
                category: 'project',
                pathOrRef: `Projects/${name}`,
                summary: 'Progetto collegato automaticamente alla rete neurale.',
                enabled: true,
                readOnly: false,
                addedAt: new Date().toISOString(),
              };
              pulseNodes([nextNode.id]);
              return [...prev, nextNode];
            });
            appendMessage('SYSTEM', `Created & linked project "${name}".`);
          }}
          onSwitchProject={(name) => {
            setCurrentProject(name);
            appendMessage('SYSTEM', `Switched project to "${name}".`);
          }}
          onMemoryUpload={(filename, content) => {
            setProjects((prev) => {
              const proj = prev[currentProject] ?? makeDefaultProject(currentProject);
              return {
                ...prev,
                [currentProject]: {
                  ...proj,
                  memories: [...proj.memories, { name: filename, content, savedAt: new Date().toISOString() }],
                },
              };
            });
            appendMessage('SYSTEM', `Uploaded memory "${filename}" into project ${currentProject}.`);
          }}
          onResetWorkspace={() => {
            try {
              localStorage.removeItem(STORAGE_KEY);
              localStorage.removeItem('jarvisLiveVoice');
              localStorage.removeItem('selectedMicId');
              localStorage.removeItem('selectedSpeakerId');
              localStorage.removeItem('selectedWebcamId');
            } catch {
              // Ignore storage errors
            }
            setSettings(DEFAULT_SETTINGS);
            setProjects({ default: makeDefaultProject('default') });
            setCurrentProject('default');
            setKasaDevices([]);
            setPrinters([]);
            setBrainSources([]);
            setAppointments([]);
            setBusinessTasks([]);
            setCallLogs([]);
            setUserPhoneNumber('');
            setUserProfile(DEFAULT_USER_PROFILE);
            setKnowledgeFacts([]);
            setSessionToken(null);
            setSelectedOS(null);
            setShowLanding(true);
            setOnboarding(DEFAULT_EMPTY_ONBOARDING);
            setShowSettings(false);
            setMessages([
              {
                id: `boot-${Date.now()}`,
                sender: 'ADA',
                text: 'Workspace ripristinato allo stato pulito.',
                time: formatClockTime(),
              },
            ]);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Confirmation, Call Alert & Memory Modals */}
      <CallAlertOverlay
        call={activeCall}
        onAnswer={(call) => {
          setCallLogs((prev) =>
            prev.map((c) => (c.id === call.id ? { ...c, status: 'answered' } : c))
          );
          appendMessage('ADA', `Chiamata attiva: ${call.reason}`);
          speakText(call.reason, true);
        }}
        onDecline={(call) => {
          setCallLogs((prev) =>
            prev.map((c) => (c.id === call.id && c.status === 'ringing' ? { ...c, status: 'declined' } : c))
          );
          setActiveCall(null);
        }}
      />
      <ConfirmationPopup request={confirmationRequest} onConfirm={handleConfirmTool} onDeny={handleDenyTool} />
      <MemoryPrompt
        isOpen={showMemoryPrompt}
        onConfirm={handleSaveMemory}
        onDeny={handleResetSession}
        onCancel={() => setShowMemoryPrompt(false)}
      />
    </div>
  );
}
