import { useCallback, useEffect, useRef, useState } from 'react';

interface LiveToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

interface UseLiveVoiceOptions {
  enabled: boolean;
  micDeviceId: string;
  voiceName?: string;
  onUserTranscript: (text: string) => void;
  onAdaTranscript: (text: string) => void;
  onToolCall: (call: LiveToolCall) => Promise<unknown>;
  onError: (msg: string) => void;
}

function float32ToInt16Base64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(Math.floor(len / 2));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return samples;
}

export function useLiveVoice({
  enabled,
  micDeviceId,
  voiceName = 'Charon',
  onUserTranscript,
  onAdaTranscript,
  onToolCall,
  onError,
}: UseLiveVoiceOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micBars, setMicBars] = useState<number[]>(() => new Array(32).fill(0));
  const [aiBars, setAiBars] = useState<number[]>(() => new Array(48).fill(0));
  const [intensity, setIntensity] = useState(0);

  const callbacksRef = useRef({ onUserTranscript, onAdaTranscript, onToolCall, onError });
  callbacksRef.current = { onUserTranscript, onAdaTranscript, onToolCall, onError };

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const speakingTimerRef = useRef<number | null>(null);

  const stopAll = useCallback(() => {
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
    try {
      wsRef.current?.close();
    } catch {
      // Ignore close error
    }
    wsRef.current = null;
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
    setMicBars(new Array(32).fill(0));
    setAiBars(new Array(48).fill(0));
  }, []);

  useEffect(() => {
    if (!enabled) {
      stopAll();
      return;
    }

    let cancelled = false;

    const start = async () => {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: micDeviceId ? { deviceId: { exact: micDeviceId } } : true,
        });
        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = mediaStream;

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const voiceQuery = encodeURIComponent(voiceName);
        const ws = new WebSocket(`${protocol}//${window.location.host}/live?voice=${voiceQuery}`);
        wsRef.current = ws;

        ws.onmessage = async (event) => {
          try {
            const msg = JSON.parse(event.data) as {
              audio?: string;
              interrupted?: boolean;
              inputTranscript?: string;
              outputTranscript?: string;
              toolCall?: LiveToolCall;
              error?: string;
            };

            if (msg.error) {
              callbacksRef.current.onError(msg.error);
              return;
            }
            if (msg.inputTranscript) {
              callbacksRef.current.onUserTranscript(msg.inputTranscript);
            }
            if (msg.outputTranscript) {
              callbacksRef.current.onAdaTranscript(msg.outputTranscript);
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

              // Update AI bars and intensity from decoded PCM chunk
              let sum = 0;
              const bars = new Array(48).fill(0);
              const step = Math.max(1, Math.floor(float32.length / 48));
              for (let i = 0; i < 48; i++) {
                const v = Math.abs(float32[i * step] || 0);
                sum += v;
                bars[i] = Math.min(255, Math.round(v * 680));
              }
              const avg = sum / 48;
              setAiBars(bars);
              setIntensity(Math.min(1, avg * 3.8));
              setIsSpeaking(true);
              if (speakingTimerRef.current) window.clearTimeout(speakingTimerRef.current);
              speakingTimerRef.current = window.setTimeout(() => setIsSpeaking(false), 600);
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
          callbacksRef.current.onError('Live voice WebSocket connection failed.');
        };

        const srcNode = inputCtx.createMediaStreamSource(mediaStream);
        const processor = inputCtx.createScriptProcessor(2048, 1, 1);
        srcNode.connect(processor);
        processor.connect(inputCtx.destination);

        processor.onaudioprocess = (ev) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const samples = ev.inputBuffer.getChannelData(0);
          let peak = 0;
          const bars = new Array(32).fill(0);
          const stride = Math.max(1, Math.floor(samples.length / 32));
          for (let i = 0; i < 32; i++) {
            const amp = Math.abs(samples[i * stride] || 0);
            if (amp > peak) peak = amp;
            bars[i] = Math.min(255, Math.round(amp * 760));
          }
          setMicBars(bars);
          setIntensity((prev) => Math.max(prev * 0.85, Math.min(1, peak * 2.2)));
          ws.send(JSON.stringify({ audio: float32ToInt16Base64(samples) }));
        };
      } catch (err) {
        callbacksRef.current.onError(
          `Microphone unavailable: ${(err as Error)?.message || 'Permission denied'}. You can still use text commands.`
        );
      }
    };

    void start();
    return () => {
      cancelled = true;
      stopAll();
    };
  }, [enabled, micDeviceId, voiceName, stopAll]);

  return { isSpeaking, micBars, aiBars, intensity };
}
