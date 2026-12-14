'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  blobToBase64,
  callAiAssist,
  normalizeAudioMime,
  pickRecorderMime,
  ReportAiSuggestion,
} from '@/lib/ai/aiAssistClient';
import { AI_STRINGS, formatAiError } from '@/lib/ai/aiStrings';
import { Language } from '@/types';
import { Loader2, Mic, Square, Sparkles } from 'lucide-react';

interface VoiceReportRecorderProps {
  language: Language;
  onSuggestion: (suggestion: ReportAiSuggestion) => void;
}

const MAX_RECORDING_SECONDS = 60;

export const VoiceReportRecorder: React.FC<VoiceReportRecorderProps> = ({
  language,
  onSuggestion,
}) => {
  const s = AI_STRINGS[language] || AI_STRINGS.ar;
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const autoStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const cleanupMedia = () => {
    if (autoStopTimerRef.current) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (tickTimerRef.current) {
      clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore stop errors on unmount
        }
      }
      cleanupMedia();
    };
  }, []);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    setError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(s.recorderUnsupported);
      return;
    }

    const chosenMime = pickRecorderMime();
    if (!chosenMime) {
      setError(s.recorderUnsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream, { mimeType: chosenMime });
      recorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const rawMime = recorder.mimeType || chosenMime;
        const chunks = [...chunksRef.current];
        cleanupMedia();

        if (!mountedRef.current) return;
        setRecording(false);

        if (chunks.length === 0) return;

        const blob = new Blob(chunks, { type: rawMime });
        if (blob.size <= 0) return;

        setProcessing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const mimeType = normalizeAudioMime(blob.type || rawMime);
          const res = await callAiAssist<ReportAiSuggestion>('voice_report', {
            audioBase64,
            mimeType,
            language,
          });

          if (!mountedRef.current) return;

          if (!res.ok) {
            setError(formatAiError(res.code, language, res.message));
            return;
          }

          onSuggestion(res.data);
        } catch {
          if (mountedRef.current) {
            setError(s.errGeneric);
          }
        } finally {
          if (mountedRef.current) {
            setProcessing(false);
          }
        }
      };

      recorder.start();
      setElapsedSeconds(0);
      setRecording(true);

      tickTimerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => Math.min(MAX_RECORDING_SECONDS, prev + 1));
      }, 1000);

      autoStopTimerRef.current = setTimeout(() => {
        stopRecording();
      }, MAX_RECORDING_SECONDS * 1000);
    } catch (err: unknown) {
      cleanupMedia();
      setRecording(false);
      const errName = err && typeof err === 'object' ? (err as { name?: string }).name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setError(s.micDenied);
      } else {
        setError(s.recorderUnsupported);
      }
    }
  };

  return (
    <div className="rounded-2xl bg-nafas-sand/70 border border-nafas-reed/20 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-bold text-[#62467D]">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{s.poweredByGemini}</span>
        </div>

        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={processing}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62467D] ${
            recording
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-[#62467D] hover:bg-[#513769] text-white'
          }`}
        >
          {processing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{s.transcribingVoice}</span>
            </>
          ) : recording ? (
            <>
              <Square className="w-3.5 h-3.5" />
              <span>
                {s.stopRecording} ({elapsedSeconds}s / {MAX_RECORDING_SECONDS}s)
              </span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5" />
              <span>{s.recordVoice}</span>
            </>
          )}
        </button>
      </div>

      <p className="text-[11px] text-nafas-neutral-slate leading-relaxed" aria-live="polite">
        {recording ? `${s.recordingTimer}: ${elapsedSeconds}s` : s.voiceHint}
      </p>

      {error && (
        <p className="text-[11px] font-bold text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};
