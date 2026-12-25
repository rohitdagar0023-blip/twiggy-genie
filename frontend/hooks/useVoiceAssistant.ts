"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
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
  continuous: boolean;
  interimResults: boolean;
  lang: string;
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
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const AUTO_SPEAK_KEY = "twiggy_genie_auto_speak";

export interface UseVoiceAssistantResult {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  voiceError: string | null;
  clearVoiceError: () => void;
  startListening: (opts: {
    baseText: string;
    onTranscript: (text: string) => void;
  }) => void;
  stopListening: () => void;
  cancelListening: (restoreText: string, onTranscript: (text: string) => void) => void;
  autoSpeak: boolean;
  setAutoSpeak: (next: boolean) => void;
  speakingMessageId: string | null;
  isPaused: boolean;
  speakMessage: (messageId: string, text: string) => void;
  togglePauseSpeech: () => void;
  stopSpeaking: () => void;
}

/**
 * Browser-native voice input (SpeechRecognition) and response playback (speechSynthesis).
 * - Never auto-enables the microphone.
 * - Never pretends to record without browser support and real microphone permission.
 * - Provides graceful fallbacks and explicit human-readable errors.
 */
export function useVoiceAssistant(): UseVoiceAssistantResult {
  const [recognitionSupported, setRecognitionSupported] = useState(false);
  const [synthesisSupported, setSynthesisSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeakState] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTextRef = useRef("");
  const baseTextRef = useRef("");
  const cancelledRef = useRef(false);

  useEffect(() => {
    setRecognitionSupported(Boolean(getSpeechRecognitionCtor()));
    setSynthesisSupported(
      typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof SpeechSynthesisUtterance !== "undefined",
    );
    try {
      setAutoSpeakState(localStorage.getItem(AUTO_SPEAK_KEY) === "1");
    } catch {
      // ignore storage errors
    }

    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const setAutoSpeak = useCallback((next: boolean) => {
    setAutoSpeakState(next);
    try {
      localStorage.setItem(AUTO_SPEAK_KEY, next ? "1" : "0");
    } catch {
      // ignore storage errors
    }
    if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      setIsPaused(false);
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
    setIsPaused(false);
  }, []);

  const speakMessage = useCallback(
    (messageId: string, text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceError("Voice playback is not supported in this browser.");
        return;
      }
      const cleaned = text.replace(/[#*_`>]+/g, "").trim();
      if (!cleaned) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = "en-IN";
      utterance.rate = 1.02;
      utterance.onstart = () => {
        setSpeakingMessageId(messageId);
        setIsPaused(false);
      };
      utterance.onend = () => {
        setSpeakingMessageId(null);
        setIsPaused(false);
      };
      utterance.onerror = () => {
        setSpeakingMessageId(null);
        setIsPaused(false);
      };
      window.speechSynthesis.speak(utterance);
    },
    [],
  );

  const togglePauseSpeech = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (!speakingMessageId) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }, [speakingMessageId]);

  const stopListening = useCallback(() => {
    cancelledRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      setIsListening(false);
    }
  }, []);

  const cancelListening = useCallback(
    (restoreText: string, onTranscript: (text: string) => void) => {
      cancelledRef.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      setIsListening(false);
      setInterimTranscript("");
      onTranscript(restoreText);
    },
    [],
  );

  const startListening = useCallback(
    ({
      baseText,
      onTranscript,
    }: {
      baseText: string;
      onTranscript: (text: string) => void;
    }) => {
      setVoiceError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError(
          "Voice input uses the built-in browser Web Speech API (no API key needed) and requires Chrome, Edge, or Safari on HTTPS or localhost. You can keep typing anytime.",
        );
        return;
      }

      // Stop any active speech playback before listening to avoid feedback loops.
      stopSpeaking();

      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }

      cancelledRef.current = false;
      baseTextRef.current = baseText.trim();
      finalTextRef.current = "";
      setInterimTranscript("");

      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-IN";

      recognition.onstart = () => {
        if (!cancelledRef.current) {
          setIsListening(true);
        }
      };

      recognition.onresult = (ev) => {
        if (cancelledRef.current) return;
        let finalChunk = "";
        let interimChunk = "";
        for (let i = 0; i < ev.results.length; i++) {
          const res = ev.results[i];
          const t = res[0]?.transcript ?? "";
          if (res.isFinal) finalChunk += `${t} `;
          else interimChunk += t;
        }
        finalTextRef.current = finalChunk.trim();
        setInterimTranscript(interimChunk.trim());

        const combined = [baseTextRef.current, finalTextRef.current, interimChunk.trim()]
          .filter(Boolean)
          .join(" ");
        onTranscript(combined);
      };

      recognition.onerror = (ev) => {
        setIsListening(false);
        setInterimTranscript("");
        if (cancelledRef.current || ev.error === "aborted") return;
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setVoiceError(
            "Microphone access was blocked. Click the lock/site-info icon in Chrome/Edge address bar -> Microphone -> Allow, then tap the mic again (no API key needed).",
          );
        } else if (ev.error === "no-speech") {
          setVoiceError("No speech detected. Check your Windows input mic and try again.");
        } else if (ev.error === "audio-capture") {
          setVoiceError("No microphone was found on this device. Check Windows Sound -> Input.");
        } else if (ev.error === "network") {
          setVoiceError(
            "Browser speech service could not be reached. Ensure internet access in Chrome/Edge, or type instead.",
          );
        } else {
          setVoiceError(
            `Voice transcription stopped (${ev.error}). You can edit the text or type instead.`,
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript("");
        if (!cancelledRef.current && finalTextRef.current) {
          const combined = [baseTextRef.current, finalTextRef.current]
            .filter(Boolean)
            .join(" ");
          onTranscript(combined);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        setIsListening(false);
        setVoiceError(
          "Could not start the microphone. Check browser permissions or type your message.",
        );
      }
    },
    [stopSpeaking],
  );

  return {
    recognitionSupported,
    synthesisSupported,
    isListening,
    interimTranscript,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    startListening,
    stopListening,
    cancelListening,
    autoSpeak,
    setAutoSpeak,
    speakingMessageId,
    isPaused,
    speakMessage,
    togglePauseSpeech,
    stopSpeaking,
  };
}
