import { useEffect, useRef, useState } from 'react';
import { Lock, Unlock, User } from 'lucide-react';

interface AuthLockProps {
  onUnlocked: () => void;
}

export default function AuthLock({ onUnlocked }: AuthLockProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [message, setMessage] = useState('Awaiting biometric verification.');

  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: true })
      .then((s) => {
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          setCameraReady(true);
          setMessage('Camera active. Click Verify Identity to unlock.');
        }
      })
      .catch(() => {
        setMessage('Camera unavailable. Use manual biometric bypass to unlock.');
      });

    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleVerify = () => {
    if (isUnlocking) return;
    setIsUnlocking(true);
    setMessage('Identity Verified. Access Granted.');
    setTimeout(() => {
      onUnlocked();
    }, 900);
  };

  const themeColor = isUnlocking ? 'text-emerald-700' : 'text-slate-900';
  const borderColor = isUnlocking ? 'border-emerald-400' : 'border-slate-200';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="System Lock Screen"
      className={`fixed inset-0 z-[9999] bg-white flex flex-col items-center justify-center font-mono select-none transition-all duration-700 ${
        isUnlocking ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className={`relative flex flex-col items-center gap-6 p-8 sm:p-10 border ${borderColor} rounded-2xl bg-white shadow-[0_24px_70px_rgba(15,23,42,0.12)]`}>
        <div className={`text-2xl sm:text-3xl font-bold tracking-[0.26em] uppercase flex items-center gap-4 ${themeColor}`}>
          {isUnlocking ? <Unlock size={30} className="text-emerald-600" /> : <Lock size={30} className="text-sky-600" />}
          {isUnlocking ? 'SYSTEM UNLOCKED' : 'SYSTEM LOCKED'}
        </div>

        <div className={`relative w-64 h-64 border-2 ${isUnlocking ? 'border-emerald-400' : 'border-sky-300'} rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center`}>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-500 ${
              cameraReady ? (isUnlocking ? 'opacity-50 grayscale' : 'opacity-100') : 'opacity-0'
            }`}
          />
          {!cameraReady && (
            <div className={`absolute inset-0 flex items-center justify-center ${isUnlocking ? 'text-emerald-600' : 'text-sky-300'}`}>
              <User size={64} />
            </div>
          )}
          {!isUnlocking && (
            <div className="absolute left-0 w-full h-1 bg-sky-500 animate-scan" />
          )}
          {isUnlocking && (
            <div className="absolute inset-0 flex items-center justify-center bg-emerald-500/15">
              <Unlock size={64} className="text-emerald-600" />
            </div>
          )}
        </div>

        <div className={`text-xs sm:text-sm tracking-widest text-center ${isUnlocking ? 'text-emerald-700' : 'text-slate-600'}`}>
          {message}
        </div>

        <button
          type="button"
          onClick={handleVerify}
          className="px-6 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-all text-xs font-bold tracking-[0.2em] uppercase cursor-pointer"
        >
          {isUnlocking ? 'Unlocking...' : 'Verify Identity & Unlock'}
        </button>
      </div>
    </div>
  );
}
