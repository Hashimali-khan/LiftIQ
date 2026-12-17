import { useEffect, useRef, useState } from 'react';

// The Web Speech API is missing from TypeScript's DOM types. Only what is used here.
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionClass = new () => Recognition;

const browser = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
const SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser settings.',
  'audio-capture': 'No microphone was found.',
  'no-speech': 'Nothing was heard. Please try again.',
};

/** Speech to text. Hide the button when `supported` is false. */
export function useSpeechInput(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => () => recognition.current?.abort(), []);

  const toggle = () => {
    if (!SpeechRecognition) return;
    if (listening) return recognition.current?.stop();
    const current = new SpeechRecognition();
    current.lang = navigator.language;
    current.interimResults = false;
    current.onresult = ({ results }) => onText(Array.from(results, (result) => result[0].transcript).join(' ').trim());
    current.onerror = ({ error }) => {
      if (error !== 'aborted') setProblem(PROBLEMS[error] ?? 'Speech input failed. Please type instead.');
    };
    current.onend = () => setListening(false);
    recognition.current = current;
    setProblem(null);
    setListening(true);
    try {
      current.start();
    } catch {
      setListening(false);
      setProblem('Speech input failed. Please type instead.');
    }
  };

  return { supported: SpeechRecognition !== undefined, listening, problem, toggle };
}
