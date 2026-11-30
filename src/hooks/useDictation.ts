// Voice input through the browser's speech recognition (Chrome, Edge, Safari; not Firefox). The
// browser does the recognition, which in Chrome and Safari means the audio goes to Google or Apple.
import { useEffect, useRef, useState } from 'react'

interface RecognitionResult {
  isFinal: boolean
  0: { transcript: string }
}

interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<RecognitionResult> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

type RecognitionClass = new () => Recognition

const Recognizer: RecognitionClass | undefined =
  typeof window === 'undefined'
    ? undefined
    : ((window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: RecognitionClass }).webkitSpeechRecognition)

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in the browser’s site settings.',
  'service-not-allowed': 'Voice input isn’t available here.',
  'audio-capture': 'No microphone found.',
  network: 'Voice input needs a connection.',
}

/**
 * `onSpoken` gets everything said since `start`, interim words included, each time it changes.
 */
export function useDictation(onSpoken: (spoken: string) => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string>()
  const recognition = useRef<Recognition | null>(null)
  const callback = useRef(onSpoken)
  useEffect(() => {
    callback.current = onSpoken
  })

  useEffect(() => () => recognition.current?.abort(), [])

  function start() {
    if (!Recognizer || recognition.current) return
    const r = new Recognizer()
    r.lang = 'en-GB'
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      const spoken = Array.from(e.results, (res) => res[0].transcript).join('')
      callback.current(spoken.trim())
    }
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') setError(ERRORS[e.error] ?? 'Voice input stopped.')
    }
    r.onend = () => {
      recognition.current = null
      setListening(false)
    }
    setError(undefined)
    recognition.current = r
    setListening(true)
    try {
      r.start()
    } catch {
      recognition.current = null
      setListening(false)
    }
  }

  function stop() {
    recognition.current?.stop()
  }

  return { supported: !!Recognizer, listening, error, start, stop }
}
