import type { AdaSettings, ChatMessage, KasaDevice, PrinterDevice, ToolId, ToolPermissions } from '../types/ada';

export const TOOL_DEFINITIONS: Array<{ id: ToolId; label: string }> = [
  { id: 'generate_cad', label: 'Generate CAD' },
  { id: 'run_web_agent', label: 'Web Agent' },
  { id: 'create_directory', label: 'Create Folder' },
  { id: 'write_file', label: 'Write File' },
  { id: 'read_directory', label: 'Read Directory' },
  { id: 'read_file', label: 'Read File' },
  { id: 'create_project', label: 'Create Project' },
  { id: 'switch_project', label: 'Switch Project' },
  { id: 'list_projects', label: 'List Projects' },
  { id: 'list_smart_devices', label: 'List Devices' },
  { id: 'control_light', label: 'Control Light' },
  { id: 'discover_printers', label: 'Discover Printers' },
  { id: 'print_stl', label: 'Print 3D Model' },
  { id: 'iterate_cad', label: 'Iterate CAD' },
  { id: 'book_appointment', label: 'Book Appointment' },
  { id: 'list_appointments', label: 'List Appointments' },
  { id: 'generate_business_report', label: 'Business Report' },
  { id: 'trigger_phone_call', label: 'Phone Call Alert' },
  { id: 'add_business_task', label: 'Add Business Task' },
  { id: 'read_authorized_source', label: 'Read Authorized Source' },
  { id: 'save_user_fact', label: 'Save User Fact' },
  { id: 'update_user_profile', label: 'Update User Profile' },
  { id: 'list_missing_info', label: 'List Missing Info' },
];

export const DEFAULT_TOOL_PERMISSIONS: ToolPermissions = {
  generate_cad: true,
  run_web_agent: true,
  write_file: false,
  read_directory: false,
  read_file: false,
  create_project: false,
  switch_project: false,
  list_projects: false,
  create_directory: false,
  iterate_cad: false,
  print_stl: false,
  discover_printers: false,
  control_light: false,
  list_smart_devices: false,
  book_appointment: false,
  list_appointments: false,
  generate_business_report: false,
  trigger_phone_call: true,
  add_business_task: false,
  read_authorized_source: false,
  save_user_fact: false,
  update_user_profile: false,
  list_missing_info: false,
};

export const DEFAULT_SETTINGS: AdaSettings = {
  face_auth_enabled: false,
  camera_flipped: false,
  cursor_sensitivity: 2.2,
  tool_permissions: { ...DEFAULT_TOOL_PERMISSIONS },
  printers: [
    {
      name: 'Creality K1',
      host: '10.0.0.142',
      port: 7125,
      type: 'moonraker',
      camera_url: null,
    },
    {
      name: 'Creality K1 SE',
      host: '10.0.0.34',
      port: 7125,
      type: 'moonraker',
      camera_url: null,
    },
  ],
  kasa_devices: [
    { ip: '10.0.0.49', alias: 'Right Room Light', model: 'KL135' },
    { ip: '10.0.0.52', alias: 'Left Office Light', model: 'KL135' },
    { ip: '10.0.0.83', alias: 'Right Office Light', model: 'KL135' },
  ],
};

export const DEFAULT_KASA_DEVICES: KasaDevice[] = [
  {
    ip: '10.0.0.49',
    alias: 'Right Room Light',
    model: 'KL135',
    is_on: true,
    has_brightness: true,
    brightness: 82,
    has_color: true,
    hsv: { h: 192, s: 85, v: 82 },
  },
  {
    ip: '10.0.0.52',
    alias: 'Left Office Light',
    model: 'KL135',
    is_on: true,
    has_brightness: true,
    brightness: 65,
    has_color: true,
    hsv: { h: 205, s: 45, v: 65 },
  },
  {
    ip: '10.0.0.83',
    alias: 'Right Office Light',
    model: 'KL135',
    is_on: false,
    has_brightness: true,
    brightness: 100,
    has_color: true,
    hsv: { h: 42, s: 30, v: 100 },
  },
];

export const DEFAULT_PRINTERS: PrinterDevice[] = [
  {
    name: 'Creality K1',
    host: '10.0.0.142',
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
  {
    name: 'Creality K1 SE',
    host: '10.0.0.34',
    port: 7125,
    printer_type: 'moonraker',
    camera_url: null,
    status: {
      state: 'idle',
      progress_percent: 0,
      temperatures: {
        hotend: { current: 23, target: 0 },
        bed: { current: 21, target: 0 },
      },
    },
  },
];

export function requiresConfirmation(
  toolName: string,
  permissions: Partial<ToolPermissions> | undefined
): boolean {
  if (!permissions) return false;
  if (!(toolName in permissions)) return false;
  return Boolean(permissions[toolName as ToolId]);
}

export function clampBrightness(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function clampHue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const mod = Math.round(value) % 360;
  return mod < 0 ? mod + 360 : mod;
}

const COLOR_NAME_TO_HSV: Record<string, { h: number; s: number; v: number }> = {
  red: { h: 0, s: 100, v: 100 },
  orange: { h: 28, s: 100, v: 100 },
  amber: { h: 38, s: 100, v: 100 },
  yellow: { h: 55, s: 100, v: 100 },
  lime: { h: 95, s: 95, v: 100 },
  green: { h: 120, s: 100, v: 100 },
  cyan: { h: 185, s: 100, v: 100 },
  teal: { h: 175, s: 90, v: 90 },
  blue: { h: 220, s: 100, v: 100 },
  indigo: { h: 245, s: 90, v: 95 },
  purple: { h: 278, s: 95, v: 100 },
  magenta: { h: 305, s: 95, v: 100 },
  pink: { h: 332, s: 75, v: 100 },
  warm: { h: 34, s: 52, v: 100 },
  'warm white': { h: 34, s: 45, v: 100 },
  cool: { h: 205, s: 22, v: 100 },
  'cool white': { h: 205, s: 20, v: 100 },
  daylight: { h: 195, s: 10, v: 100 },
  white: { h: 0, s: 0, v: 100 },
};

export function colorNameToHsv(name: string): { h: number; s: number; v: number } | null {
  const key = name.trim().toLowerCase();
  return COLOR_NAME_TO_HSV[key] ?? null;
}

export function sanitizeProjectName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || 'default';
}

export function formatMemoryTranscript(messages: ChatMessage[], projectName: string): string {
  const header = [
    `# J.A.R.V.I.S Memory Transcript`,
    `Project: ${projectName}`,
    `Saved: ${new Date().toISOString()}`,
    `Entries: ${messages.length}`,
    `---`,
    '',
  ];
  const body = messages.map((m) => `[${m.time}] ${m.sender}: ${m.text}`);
  return [...header, ...body].join('\n');
}

export function formatClockTime(date: Date = new Date()): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export function bringsWindowToFront(order: string[], id: string): string[] {
  const filtered = order.filter((item) => item !== id);
  return [...filtered, id];
}
