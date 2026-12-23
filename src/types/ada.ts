export type WindowId =
  | 'visualizer'
  | 'chat'
  | 'tools'
  | 'video'
  | 'cad'
  | 'browser'
  | 'kasa'
  | 'printer'
  | 'sources'
  | 'agenda'
  | 'reports'
  | 'knowledge';

export interface Position {
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

export interface ChatMessage {
  id: string;
  sender: 'USER' | 'ADA' | 'SYSTEM';
  text: string;
  time: string;
  toolCall?: string;
  error?: boolean;
}

export type CadPrimitiveType =
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'sphere'
  | 'torus'
  | 'hex'
  | 'ring'
  | 'capsule';

export interface CadPartSpec {
  id: string;
  name: string;
  type: CadPrimitiveType;
  /** Dimensions in mm-like model units */
  dimensions: [number, number, number];
  /** [x, y, z] position */
  position: [number, number, number];
  /** [rx, ry, rz] Euler rotation in degrees */
  rotation: [number, number, number];
  color?: string;
  metalness?: number;
  roughness?: number;
}

export interface CadSpec {
  name: string;
  description: string;
  units: 'mm';
  parts: CadPartSpec[];
  notes?: string;
  version: number;
  updatedAt: string;
}

export interface CadRetryInfo {
  attempt: number;
  maxAttempts: number;
  error: string | null;
}

export interface KasaDevice {
  ip: string;
  alias: string;
  model: string;
  is_on: boolean;
  has_brightness: boolean;
  brightness: number;
  has_color: boolean;
  hsv: { h: number; s: number; v: number };
}

export interface PrinterStatus {
  state: 'idle' | 'printing' | 'paused' | 'complete' | 'error';
  progress_percent: number;
  filename?: string;
  time_remaining?: string;
  temperatures: {
    hotend: { current: number; target: number };
    bed: { current: number; target: number };
  };
}

export interface PrinterDevice {
  name: string;
  host: string;
  port: number;
  printer_type: 'moonraker' | 'octoprint' | 'bambu';
  camera_url?: string | null;
  status: PrinterStatus;
}

export interface SlicingProgress {
  percent: number;
  message: string;
  active: boolean;
  stage: 'idle' | 'slicing' | 'uploading' | 'printing' | 'complete' | 'error';
  printerName?: string;
  filename?: string;
}

export type ToolId =
  | 'generate_cad'
  | 'run_web_agent'
  | 'create_directory'
  | 'write_file'
  | 'read_directory'
  | 'read_file'
  | 'create_project'
  | 'switch_project'
  | 'list_projects'
  | 'list_smart_devices'
  | 'control_light'
  | 'discover_printers'
  | 'print_stl'
  | 'iterate_cad'
  | 'book_appointment'
  | 'list_appointments'
  | 'generate_business_report'
  | 'trigger_phone_call'
  | 'add_business_task'
  | 'read_authorized_source'
  | 'save_user_fact'
  | 'update_user_profile'
  | 'list_missing_info';

export type ToolPermissions = Record<ToolId, boolean>;

export interface AdaSettings {
  face_auth_enabled: boolean;
  camera_flipped: boolean;
  cursor_sensitivity: number;
  tool_permissions: ToolPermissions;
  printers: Array<{
    name: string;
    host: string;
    port: number;
    type: 'moonraker' | 'octoprint' | 'bambu';
    camera_url: string | null;
  }>;
  kasa_devices: Array<{
    ip: string;
    alias: string;
    model: string;
  }>;
}

export interface ProjectFile {
  path: string;
  content: string;
  updatedAt: string;
}

export interface ProjectRecord {
  name: string;
  createdAt: string;
  files: ProjectFile[];
  memories: Array<{ name: string; content: string; savedAt: string }>;
  cadSpec: CadSpec | null;
}

export interface ConfirmationRequest {
  id: string;
  tool: ToolId | string;
  args: Record<string, unknown>;
}

export interface BrowserSource {
  url: string;
  title?: string;
}

export interface BrowserState {
  query: string;
  summary: string;
  sources: BrowserSource[];
  logs: string[];
  loading: boolean;
  error: string | null;
}

export interface PendingToolExecution {
  id: string;
  name: ToolId | string;
  args: Record<string, unknown>;
}
