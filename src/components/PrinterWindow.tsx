import { useState, type MouseEvent } from 'react';
import { Clock, FileText, Play, Printer, RefreshCw, Thermometer, X } from 'lucide-react';
import type { Position, PrinterDevice, SlicingProgress } from '../types/ada';

interface PrinterWindowProps {
  printers: PrinterDevice[];
  slicingProgress: SlicingProgress;
  activeCadName: string;
  position: Position;
  zIndex: number;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onAddPrinter: (name: string, host: string) => void;
  onDiscover: () => void;
  onStartPrint: (printerName: string) => void;
}

export default function PrinterWindow({
  printers,
  slicingProgress,
  activeCadName,
  position,
  zIndex,
  onMouseDown,
  onClose,
  onAddPrinter,
  onDiscover,
  onStartPrint,
}: PrinterWindowProps) {
  const [nameInput, setNameInput] = useState('');
  const [ipInput, setIpInput] = useState('');
  const [isDiscovering, setIsDiscovering] = useState(false);

  const handleAdd = () => {
    const ip = ipInput.trim();
    if (!ip) return;
    onAddPrinter(nameInput.trim() || ip, ip);
    setNameInput('');
    setIpInput('');
  };

  const handleDiscover = () => {
    setIsDiscovering(true);
    onDiscover();
    setTimeout(() => setIsDiscovering(false), 600);
  };

  const getStatusColor = (state: string) => {
    const s = state.toLowerCase();
    if (s.includes('print')) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (s.includes('paus')) return 'text-amber-700 bg-amber-50 border-amber-200';
    if (s.includes('error') || s.includes('fail')) return 'text-red-700 bg-red-50 border-red-200';
    if (s.includes('complete')) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    return 'text-sky-700 bg-sky-50 border-sky-200';
  };

  return (
    <section
      id="printer"
      aria-label="3D Printers Fleet Window"
      onMouseDown={onMouseDown}
      style={{
        position: 'absolute',
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -50%)',
        width: 380,
        zIndex,
      }}
      className="pointer-events-auto bg-white border border-slate-200 rounded-2xl shadow-[0_14px_45px_rgba(15,23,42,0.12)] overflow-hidden flex flex-col max-w-[calc(100vw-20px)]"
    >
      {/* Header */}
      <div
        data-drag-handle
        className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-2">
          <Printer size={16} className="text-emerald-600" />
          <span className="text-xs font-bold tracking-widest text-slate-900 uppercase">3D Printers</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDiscover}
            aria-label="Discover 3D printers"
            className={`p-1.5 hover:bg-slate-200/70 rounded-full transition-colors cursor-pointer ${
              isDiscovering ? 'animate-spin text-emerald-600' : 'text-slate-500 hover:text-emerald-600'
            }`}
          >
            <RefreshCw size={14} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D Printers window"
            className="p-1.5 hover:bg-slate-200/70 rounded-full text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="p-4 max-h-[490px] overflow-y-auto custom-scrollbar space-y-3 bg-white">
        <div className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
          Simulated Moonraker Pipeline (local LAN 10.0.0.x printers unreachable from cloud)
        </div>

        {/* Manual Add Section */}
        <form
          className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            handleAdd();
          }}
        >
          <div className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Manual Add</div>
          <label htmlFor="printer-name-input" className="sr-only">
            Printer Name
          </label>
          <input
            id="printer-name-input"
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Printer Name (e.g. Bambu P1S)"
            className="w-full bg-white border border-slate-200 rounded px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 outline-none placeholder:text-slate-400"
          />
          <div className="flex gap-2">
            <label htmlFor="printer-ip-input" className="sr-only">
              Printer IP Address
            </label>
            <input
              id="printer-ip-input"
              type="text"
              value={ipInput}
              onChange={(e) => setIpInput(e.target.value)}
              placeholder="IP Address (e.g. 192.168.1.50)"
              className="flex-1 bg-white border border-slate-200 rounded px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 rounded transition-colors cursor-pointer"
            >
              Add
            </button>
          </div>
        </form>

        {/* Slicing Pipeline Card */}
        {(slicingProgress.active || slicingProgress.percent > 0) && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="text-[10px] uppercase text-blue-700 font-bold mb-2 tracking-wider flex justify-between">
              <span>Preparation Pipeline</span>
              <span>{slicingProgress.percent}%</span>
            </div>
            <div className="flex items-center gap-2 mb-2 text-[10px] text-slate-400">
              <span className={slicingProgress.stage === 'slicing' ? 'text-emerald-700 font-bold' : ''}>
                ● Slicing
              </span>
              <div className="h-px flex-1 bg-slate-200" />
              <span className={slicingProgress.stage === 'uploading' ? 'text-sky-700 font-bold' : ''}>
                ● Upload
              </span>
              <div className="h-px flex-1 bg-slate-200" />
              <span className={slicingProgress.stage === 'printing' || slicingProgress.stage === 'complete' ? 'text-emerald-700 font-bold' : ''}>
                ● Print
              </span>
            </div>
            <div className="w-full h-1.5 bg-blue-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-600 transition-all duration-300"
                style={{ width: `${slicingProgress.percent}%` }}
              />
            </div>
            <div className="text-[10px] text-blue-800 mt-1.5 truncate">{slicingProgress.message}</div>
          </div>
        )}

        {/* Printer Cards */}
        <div className="space-y-2.5">
          {printers.map((printer) => (
            <div
              key={`${printer.name}-${printer.host}`}
              className="bg-slate-50 border border-slate-200 rounded-lg p-3 hover:border-emerald-300 transition-all"
            >
              <div className="flex justify-between items-start gap-2 mb-2">
                <div>
                  <div className="font-bold text-sm text-slate-900">{printer.name}</div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                    {printer.host}:{printer.port} • {printer.printer_type}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onStartPrint(printer.name)}
                    disabled={slicingProgress.active}
                    title={`Slice & print ${activeCadName}`}
                    className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-100 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded disabled:opacity-40 cursor-pointer"
                  >
                    <Play size={10} />
                    <span>Print</span>
                  </button>
                  <div
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(
                      printer.status.state
                    )}`}
                  >
                    {printer.status.state.toUpperCase()}
                  </div>
                </div>
              </div>

              {printer.status.progress_percent > 0 && (
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mb-2">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${printer.status.progress_percent}%` }}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-600 pt-2 border-t border-slate-200">
                {printer.status.filename && (
                  <div className="col-span-2 flex items-center gap-1.5 truncate text-sky-700">
                    <FileText size={10} className="text-emerald-600 shrink-0" />
                    <span className="truncate">{printer.status.filename}</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Thermometer size={10} className="text-red-500" />
                  <span>
                    E: {Math.round(printer.status.temperatures.hotend.current)}°C
                    {printer.status.temperatures.hotend.target > 0
                      ? ` / ${printer.status.temperatures.hotend.target}°C`
                      : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Thermometer size={10} className="text-blue-500" />
                  <span>
                    B: {Math.round(printer.status.temperatures.bed.current)}°C
                    {printer.status.temperatures.bed.target > 0
                      ? ` / ${printer.status.temperatures.bed.target}°C`
                      : ''}
                  </span>
                </div>
                {printer.status.time_remaining && (
                  <div className="col-span-2 flex items-center gap-1.5 text-amber-700">
                    <Clock size={10} />
                    <span>{printer.status.time_remaining} left</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
