import { useEffect, useState } from 'react';
import { PhoneCall, PhoneOff, Volume2 } from 'lucide-react';
import type { PhoneCallEvent } from '../features/jarvis_abilities/businessLogic';

interface CallAlertOverlayProps {
  call: PhoneCallEvent | null;
  onAnswer: (call: PhoneCallEvent) => void;
  onDecline: (call: PhoneCallEvent) => void;
}

export default function CallAlertOverlay({ call, onAnswer, onDecline }: CallAlertOverlayProps) {
  const [answered, setAnswered] = useState(false);

  useEffect(() => {
    setAnswered(false);
    if (!call) return;
    let ctx: AudioContext | null = null;
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        ctx = new AudioCtor();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14);
        gain.gain.setValueAtTime(0.04, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.42);
      }
    } catch {
      // Autoplay might be blocked before user gesture
    }
    return () => {
      try {
        ctx?.close();
      } catch {
        // Ignore close error
      }
    };
  }, [call]);

  if (!call) return null;

  return (
    <div
      id="call-alert-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-label="Chiamata di J.A.R.V.I.S"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-white/80 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border border-amber-300 bg-white shadow-[0_20px_60px_rgba(15,23,42,0.16)] p-6 text-center space-y-4">
        <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
          {!answered && (
            <>
              <span className="absolute inset-0 rounded-full border-2 border-amber-400 animate-ping" />
              <span className="absolute inset-2 rounded-full border border-sky-400" />
            </>
          )}
          <div className="relative w-14 h-14 rounded-full bg-amber-50 border border-amber-400 flex items-center justify-center text-amber-600">
            {answered ? <Volume2 size={24} /> : <PhoneCall size={24} />}
          </div>
        </div>

        <div>
          <p className="text-[10px] tracking-[0.22em] text-amber-700 font-bold">
            {call.urgency === 'urgent' ? 'CHIAMATA URGENTE J.A.R.V.I.S' : 'AVVISO CHIAMATA J.A.R.V.I.S'}
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-1">
            {answered ? 'Collegamento Vocale In-App' : 'Contatto Richiesto'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">{call.phoneNumber || 'Numero non configurato'}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 leading-relaxed">
          {call.reason}
        </div>

        <p className="text-[10px] text-slate-500">
          Alert in-app attivo (Twilio non configurato). Per far squillare realmente il cellulare imposta TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN e TWILIO_FROM_NUMBER in Settings → Secrets.
        </p>

        <div className="flex items-center justify-center gap-3 pt-1">
          {!answered ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setAnswered(true);
                  onAnswer(call);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
              >
                <PhoneCall size={14} /> Rispondi
              </button>
              <button
                type="button"
                onClick={() => onDecline(call)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-red-50 hover:bg-red-100 border border-red-300 text-red-700 font-bold text-xs cursor-pointer"
              >
                <PhoneOff size={14} /> Rifiuta
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onDecline(call)}
              className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer"
            >
              Chiudi Briefing
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
