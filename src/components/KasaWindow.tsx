import { useState, type MouseEvent } from 'react';
import { Palette, Power, RefreshCw, Sun, X } from 'lucide-react';
import type { KasaDevice, Position } from '../types/ada';

interface KasaWindowProps {
  devices: KasaDevice[];
  position: Position;
  zIndex: number;
  isDragging: boolean;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onToggleDevice: (ip: string) => void;
  onChangeBrightness: (ip: string, value: number) => void;
  onChangeColor: (ip: string, hue: number) => void;
  onRediscover: () => void;
}

export default function KasaWindow({
  devices,
  position,
  zIndex,
  isDragging,
  onMouseDown,
  onClose,
  onToggleDevice,
  onChangeBrightness,
  onChangeColor,
  onRediscover,
}: KasaWindowProps) {
  const [isScanning, setIsScanning] = useState(false);

  const handleScan = () => {
    setIsScanning(true);
    onRediscover();
    setTimeout(() => setIsScanning(false), 650);
  };

  return (
    <section
      id="kasa"
      aria-label="Kasa Smart Control Window"
      onMouseDown={onMouseDown}
      className={`absolute flex flex-col gap-2 p-4 rounded-2xl bg-white border border-slate-200 transition-shadow duration-200 select-none pointer-events-auto max-w-[calc(100vw-20px)] ${
        isDragging ? 'ring-2 ring-emerald-500 shadow-lg' : 'shadow-[0_14px_45px_rgba(15,23,42,0.12)]'
      }`}
      style={{
        left: position.x,
        top: position.y,
        width: 320,
        minHeight: 220,
        transform: 'translate(-50%, -50%)',
        zIndex,
      }}
    >
      <div
        data-drag-handle
        className="flex items-center justify-between pb-2 border-b border-slate-200 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${devices.some((d) => d.is_on) ? 'bg-emerald-500' : 'bg-slate-400'}`} />
          <h3 className="font-bold text-slate-900 tracking-wider text-sm">SMART CONTROL</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Smart Control window"
          className="p-1 rounded hover:bg-slate-100 transition-colors text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      <div className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
        Virtual LAN Bridge (browser cannot directly reach private 10.0.0.x bulbs)
      </div>

      <div className="flex-1 overflow-y-auto max-h-[340px] custom-scrollbar pr-0.5 space-y-2.5 mt-1">
        {isScanning ? (
          <div className="flex flex-col items-center justify-center p-8 gap-3">
            <div className="w-6 h-6 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-sky-700">Scanning Local Bridge...</span>
          </div>
        ) : (
          devices.map((dev) => {
            const glowColor = `hsl(${dev.hsv.h} ${dev.hsv.s}% 52%)`;
            return (
              <div
                key={dev.ip}
                className="p-3 bg-slate-50 rounded-lg border border-slate-200 hover:border-sky-300 transition-all"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-slate-300"
                      style={{
                        backgroundColor: dev.is_on ? glowColor : '#cbd5e1',
                      }}
                    />
                    <div className="flex flex-col">
                      <span className="font-bold text-sm text-slate-900 leading-tight">{dev.alias}</span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {dev.ip} • {dev.model}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleDevice(dev.ip)}
                    aria-label={`Toggle ${dev.alias} ${dev.is_on ? 'off' : 'on'}`}
                    aria-pressed={dev.is_on}
                    className={`p-2 rounded-full transition-all cursor-pointer ${
                      dev.is_on
                        ? 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                        : 'bg-white border border-slate-200 text-slate-400 hover:text-slate-800'
                    }`}
                  >
                    <Power size={16} />
                  </button>
                </div>

                {dev.has_brightness && dev.is_on && (
                  <div className="flex items-center gap-2 mt-2">
                    <Sun size={13} className="text-amber-500 shrink-0" />
                    <label htmlFor={`bri-${dev.ip}`} className="sr-only">
                      {dev.alias} brightness
                    </label>
                    <input
                      id={`bri-${dev.ip}`}
                      type="range"
                      min={0}
                      max={100}
                      value={dev.brightness}
                      onChange={(e) => onChangeBrightness(dev.ip, Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 rounded-full accent-sky-600 cursor-pointer"
                    />
                    <span className="text-[10px] text-sky-700 font-bold w-7 text-right">{dev.brightness}%</span>
                  </div>
                )}

                {dev.has_color && dev.is_on && (
                  <div className="flex items-center gap-2 mt-2">
                    <Palette size={13} className="text-purple-500 shrink-0" />
                    <label htmlFor={`hue-${dev.ip}`} className="sr-only">
                      {dev.alias} color hue
                    </label>
                    <input
                      id={`hue-${dev.ip}`}
                      type="range"
                      min={0}
                      max={359}
                      value={dev.hsv.h}
                      onChange={(e) => onChangeColor(dev.ip, Number(e.target.value))}
                      className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                      style={{
                        background:
                          'linear-gradient(to right, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #d946ef, #ef4444)',
                      }}
                    />
                    <span className="text-[10px] text-sky-700 font-bold w-7 text-right">{dev.hsv.h}°</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
        <span>{devices.filter((d) => d.is_on).length} / {devices.length} active</span>
        <button
          type="button"
          onClick={handleScan}
          aria-label="Rescan smart lights"
          className="flex items-center gap-1 px-2 py-1 rounded hover:bg-sky-50 text-sky-700 font-bold transition-colors cursor-pointer"
        >
          <RefreshCw size={12} className={isScanning ? 'animate-spin' : ''} />
          <span>RESCAN</span>
        </button>
      </div>
    </section>
  );
}
