import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeLevelBars,
  downsampleTo16k,
  float32ToInt16Base64,
} from '../utils/audioResample';

export type MicVoiceStatus =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'fallback_speech'
  | 'error';

interface LiveToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface UseLiveVoiceOptions {
  enabled: boolean;
  micDeviceId: string;
  voiceName?: string;
  onUserTranscript: (text: string) => void;
  onAdaTranscript: (text: string) => void;
  onTurnComplete?: () => void;
  onFinalSpeechCommand?: (text: string) => void;
  onDevicesUpdated?: () => void;
  onToolCall: (call: LiveToolCall) => Promise<unknown>;
  onError: (msg: string) => void;
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(Math.floor(len / 2));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return samples;
}

async function openMicStream(preferredDeviceId: string): Promise<MediaStream> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Questo browser non supporta l’accesso al microfono.');
  }

  const baseConstraints: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };

  if (preferredDeviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { ...baseConstraints, deviceId: { exact: preferredDeviceId } },
      });
    } catch (err) {
      const name = (err as { name?: string })?.name || '';
      // If saved device was unplugged or invalid, transparently fall back to default mic
      if (name === 'OverconstrainedError' || name === 'NotFoundError') {
        return navigator.mediaDevices.getUserMedia({ audio: baseConstraints });
      }
      throw err;
    }
  }

  return navigator.mediaDevices.getUserMedia({ audio: baseConstraints });
}

function formatMicErrorMessage(err: unknown): string {
  const name = (err as { name?: string })?.name || '';
  const message = (err as { message?: string })?.message || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permesso microfono negato. Consenti il microfono dal lucchetto nella barra degli indirizzi e riprova.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Nessun microfono rilevato. Collega un microfono e riprova.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Il microfono è già occupato da un’altra applicazione. Chiudila e riprova.';
  }
  return message || 'Impossibile attivare il microfono.';
}

export function useLiveVoice({
  enabled,
  micDeviceId,
  voiceName = 'Charon',
  onUserTranscript,
  onAdaTranscript,
  onTurnComplete,
  onFinalSpeechCommand,
  onDevicesUpdated,
  onToolCall,
  onError,
}: UseLiveVoiceOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [status, setStatus] = useState<MicVoiceStatus>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [micLevel, setMicLevel] = useState<number>(0);
  const [micBars, setMicBars] = useState<number[]>(() => new Array(32).fill(0));
  const [aiBars, setAiBars] = useState<number[]>(() => new Array(48).fill(0));
  const [intensity, setIntensity] = useState(0);

  const callbacksRef = useRef({
    onUserTranscript,
    onAdaTranscript,
    onTurnComplete,
    onFinalSpeechCommand,
    onDevicesUpdated,
    onToolCall,
    onError,
  });
  callbacksRef.current = {
    onUserTranscript,
    onAdaTranscript,
    onTurnComplete,
    onFinalSpeechCommand,
    onDevicesUpdated,
    onToolCall,
    onError,
  };

  const wsRef = useRef<WebSocket | null>(null);
  const wsReadyRef = useRef<boolean>(false);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recognitionActiveRef = useRef<boolean>(false);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const speakingTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const lastUiMeterRef = useRef<number>(0);

  const stopSpeechRecognition = useCallback(() => {
    recognitionActiveRef.current = false;
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore
      }
    }
    setInterimTranscript('');
  }, []);

  const stopAll = useCallback(() => {
    stopSpeechRecognition();
    wsReadyRef.current = false;
    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;

    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      wsRef.current.onclose = null;
      try {
        wsRef.current.close();
      } catch {
        // Ignore close error
      }
      wsRef.current = null;
    }

    if (processorNodeRef.current) {
      processorNodeRef.current.onaudioprocess = null;
      try {
        processorNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }
    if (muteGainRef.current) {
      try {
        muteGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      muteGainRef.current = null;
    }

    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    setIsSpeaking(false);
    setIntensity(0);
    setMicLevel(0);
    setMicBars(new Array(32).fill(0));
    setAiBars(new Array(48).fill(0));
  }, [stopSpeechRecognition]);

  useEffect(() => {
    if (!enabled) {
      stopAll();
      setStatus('idle');
      setStatusMessage('');
      return;
    }

    let cancelled = false;
    let fallbackStarted = false;

    const startSpeechFallback = (reasonNote?: string) => {
      if (cancelled || fallbackStarted) return;
      fallbackStarted = true;
      wsReadyRef.current = false;

      if (wsRef.current) {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        try {
          wsRef.current.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }

      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        const msg =
          reasonNote ||
          'La modalità vocale live non è raggiungibile e questo browser non supporta la dettatura vocale.';
        setStatus('error');
        setStatusMessage(msg);
        callbacksRef.current.onError(msg);
        return;
      }

      const rec = new Ctor();
      rec.lang = 'it-IT';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;
      recognitionActiveRef.current = true;

      setStatus('fallback_speech');
      setStatusMessage('In ascolto (dettatura vocale attiva)...');

      rec.onstart = () => {
        if (!cancelled) {
          setStatus('fallback_speech');
          setStatusMessage('In ascolto (dettatura vocale attiva)...');
        }
      };

      rec.onresult = (ev) => {
        if (cancelled) return;
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
          const result = ev.results[i];
          const transcript = result[0]?.transcript?.trim() || '';
          if (!transcript) continue;
          if (result.isFinal) {
            setInterimTranscript('');
            callbacksRef.current.onFinalSpeechCommand?.(transcript);
          } else {
            interim += `${interim ? ' ' : ''}${transcript}`;
          }
        }
        setInterimTranscript(interim);
      };

      rec.onerror = (ev) => {
        if (cancelled) return;
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          const msg = 'Permesso microfono negato nel browser.';
          recognitionActiveRef.current = false;
          setStatus('error');
          setStatusMessage(msg);
          callbacksRef.current.onError(msg);
          return;
        }
        if (ev.error === 'audio-capture') {
          const msg = 'Nessun microfono disponibile per la dettatura.';
          recognitionActiveRef.current = false;
          setStatus('error');
          setStatusMessage(msg);
          callbacksRef.current.onError(msg);
          return;
        }
        // 'no-speech' and 'aborted' are normal pauses — keep listening
      };

      rec.onend = () => {
        if (cancelled || !recognitionActiveRef.current) return;
        restartTimerRef.current = window.setTimeout(() => {
          if (cancelled || !recognitionActiveRef.current || !recognitionRef.current) return;
          try {
            recognitionRef.current.start();
          } catch {
            // Already restarting
          }
        }, 280);
      };

      try {
        rec.start();
      } catch {
        // Ignore duplicate start race
      }
    };

    const start = async () => {
      setStatus('connecting');
      setStatusMessage('Attivazione microfono...');

      try {
        const mediaStream = await openMicStream(micDeviceId);
        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = mediaStream;
        // Refresh device labels now that permission was granted
        callbacksRef.current.onDevicesUpdated?.();

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        // Use native hardware sample rate so Chrome/Safari/Windows mics never drop frames silently
        const inputCtx = new AudioCtx();
        const outputCtx = new AudioCtx({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;

        if (inputCtx.state === 'suspended') {
          await inputCtx.resume().catch(() => {});
        }
        if (outputCtx.state === 'suspended') {
          await outputCtx.resume().catch(() => {});
        }

        const srcNode = inputCtx.createMediaStreamSource(mediaStream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        // Zero-gain node prevents microphone feedback/echo while keeping onaudioprocess active
        const muteGain = inputCtx.createGain();
        muteGain.gain.value = 0;

        sourceNodeRef.current = srcNode;
        processorNodeRef.current = processor;
        muteGainRef.current = muteGain;

        srcNode.connect(processor);
        processor.connect(muteGain);
        muteGain.connect(inputCtx.destination);

        processor.onaudioprocess = (ev) => {
          if (cancelled) return;
          const rawSamples = ev.inputBuffer.getChannelData(0);
          const now = performance.now();

          if (now - lastUiMeterRef.current >= 45) {
            lastUiMeterRef.current = now;
            const { bars, rms, peak } = computeLevelBars(rawSamples, 32, 760);
            const norm = Math.min(1, Math.max(rms * 4.2, peak * 1.4));
            setMicBars(bars);
            setMicLevel(norm);
            setIntensity((prev) => Math.max(prev * 0.82, norm));
          }

          if (wsReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
            const pcm16k = downsampleTo16k(rawSamples, inputCtx.sampleRate, 16000);
            if (pcm16k.length > 0) {
              wsRef.current.send(JSON.stringify({ audio: float32ToInt16Base64(pcm16k) }));
            }
          }
        };

        // Open Gemini Live WebSocket bridge; if unreachable, seamlessly switch to SpeechRecognition fallback
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const voiceQuery = encodeURIComponent(voiceName);
        const ws = new WebSocket(`${protocol}//${window.location.host}/live?voice=${voiceQuery}`);
        wsRef.current = ws;

        const connectTimeout = window.setTimeout(() => {
          if (!cancelled && !wsReadyRef.current) {
            startSpeechFallback('Connessione live lenta: passo alla dettatura vocale.');
          }
        }, 5500);

        ws.onmessage = async (event) => {
          if (cancelled) return;
          try {
            const msg = JSON.parse(event.data) as {
              status?: string;
              audio?: string;
              interrupted?: boolean;
              turnComplete?: boolean;
              inputTranscript?: string;
              outputTranscript?: string;
              toolCall?: LiveToolCall;
              error?: string;
            };

            if (msg.status === 'connected') {
              window.clearTimeout(connectTimeout);
              wsReadyRef.current = true;
              setStatus('live');
              setStatusMessage('In ascolto live...');
              return;
            }
            if (msg.status === 'disconnected') {
              window.clearTimeout(connectTimeout);
              wsReadyRef.current = false;
              if (!fallbackStarted) {
                startSpeechFallback('Sessione live chiusa: attivo la dettatura vocale.');
              }
              return;
            }
            if (msg.error) {
              window.clearTimeout(connectTimeout);
              wsReadyRef.current = false;
              startSpeechFallback(msg.error);
              return;
            }
            if (msg.inputTranscript) {
              callbacksRef.current.onUserTranscript(msg.inputTranscript);
            }
            if (msg.outputTranscript) {
              callbacksRef.current.onAdaTranscript(msg.outputTranscript);
            }
            if (msg.turnComplete) {
              callbacksRef.current.onTurnComplete?.();
            }
            if (msg.interrupted) {
              activeSourcesRef.current.forEach((src) => {
                try {
                  src.stop();
                } catch {
                  // Ignore
                }
              });
              activeSourcesRef.current.clear();
              nextStartTimeRef.current = outputCtx.currentTime;
              setIsSpeaking(false);
            }
            if (msg.audio && outputCtx.state !== 'closed') {
              if (outputCtx.state === 'suspended') {
                await outputCtx.resume().catch(() => {});
              }
              const float32 = base64PcmToFloat32(msg.audio);
              const audioBuffer = outputCtx.createBuffer(1, float32.length, 24000);
              audioBuffer.getChannelData(0).set(float32);

              const source = outputCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputCtx.destination);
              const startAt = Math.max(outputCtx.currentTime + 0.02, nextStartTimeRef.current);
              source.start(startAt);
              nextStartTimeRef.current = startAt + audioBuffer.duration;
              activeSourcesRef.current.add(source);
              source.onended = () => {
                activeSourcesRef.current.delete(source);
                if (activeSourcesRef.current.size === 0) setIsSpeaking(false);
              };

              const { bars, rms } = computeLevelBars(float32, 48, 720);
              setAiBars(bars);
              setIntensity(Math.min(1, rms * 4.5));
              setIsSpeaking(true);
              if (speakingTimerRef.current) window.clearTimeout(speakingTimerRef.current);
              speakingTimerRef.current = window.setTimeout(() => setIsSpeaking(false), 650);
            }
            if (msg.toolCall) {
              const result = await callbacksRef.current.onToolCall(msg.toolCall);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    toolResponse: {
                      id: msg.toolCall.id,
                      name: msg.toolCall.name,
                      result,
                    },
                  })
                );
              }
            }
          } catch {
            // Ignore malformed socket message
          }
        };

        ws.onerror = () => {
          window.clearTimeout(connectTimeout);
          if (!cancelled && !fallbackStarted) {
            startSpeechFallback('Bridge audio live non disponibile: attivo la dettatura vocale.');
          }
        };

        ws.onclose = () => {
          window.clearTimeout(connectTimeout);
          wsReadyRef.current = false;
          if (!cancelled && !fallbackStarted) {
            startSpeechFallback('Connessione live terminata: attivo la dettatura vocale.');
          }
        };
      } catch (err) {
        const msg = formatMicErrorMessage(err);
        setStatus('error');
        setStatusMessage(msg);
        callbacksRef.current.onError(msg);
      }
    };

    void start();
    return () => {
      cancelled = true;
      stopAll();
    };
  }, [enabled, micDeviceId, voiceName, stopAll]);

  return {
    isSpeaking,
    status,
    statusMessage,
    interimTranscript,
    micLevel,
    micBars,
    aiBars,
    intensity,
  };
}
