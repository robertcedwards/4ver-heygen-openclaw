import React, { useCallback, useEffect, useRef, useState } from 'react'
import ReactDOM from 'react-dom/client'

import { HeyGenClient, HeyGenConfig } from './HeyGenClient'
import { OpenClawClient, WARREN_SOUL_PROMPT } from './OpenClawClient'
import { WhisperClient } from './WhisperClient'

import './styles.css'

// Configuration
const HEYGEN_API_KEY = import.meta.env.VITE_HEYGEN_API_KEY
const OPENCLAW_API_KEY = import.meta.env.VITE_OPENCLAW_API_KEY || ''
const ANTHROPIC_API_KEY = import.meta.env.VITE_ANTHROPIC_API_KEY || ''
const OPENAI_API_KEY = import.meta.env.VITE_OPENAI_API_KEY

// Avatar & Voice IDs
const HEYGEN_AVATAR_ID = import.meta.env.VITE_HEYGEN_AVATAR_ID || 'your-warren-avatar-id'
const ELEVENLABS_VOICE_ID = import.meta.env.VITE_ELEVENLABS_VOICE_ID || 'your-warren-voice-id'

// Clawdbot config
const OPENCLAW_BASE_URL = import.meta.env.VITE_OPENCLAW_BASE_URL || 'http://localhost:3033'
const OPENCLAW_AGENT_ID = import.meta.env.VITE_OPENCLAW_AGENT_ID || 'warren-buffett'
const WARREN_SESSION_KEY = import.meta.env.VITE_WARREN_SESSION_KEY || ''

// Mode: 'clawdbot' | 'direct'
const USE_DIRECT_API = import.meta.env.VITE_USE_DIRECT_API === 'true'

// Initialize clients
const heygenClient = new HeyGenClient()
const openclawClient = new OpenClawClient(
  OPENCLAW_API_KEY, 
  OPENCLAW_AGENT_ID,
  OPENCLAW_BASE_URL,
  WARREN_SESSION_KEY
)
const whisperClient = new WhisperClient(OPENAI_API_KEY)

// Chroma key settings
const CHROMA_KEY = {
  r: 0,    // Target green: R
  g: 177,  // Target green: G  
  b: 64,   // Target green: B
  threshold: 100,  // Color distance threshold
  smoothing: 0.1,  // Edge smoothing
}

const App: React.FC = () => {
  // State
  const [inputText, setInputText] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isConnecting, setIsConnecting] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const [error, setError] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [transcript, setTranscript] = useState<Array<{role: string, text: string}>>([])
  const [sessionId, setSessionId] = useState('')
  const [connectionMode, setConnectionMode] = useState<'clawdbot' | 'direct'>(
    USE_DIRECT_API ? 'direct' : 'clawdbot'
  )

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const animationFrameRef = useRef<number | null>(null)

  // Chroma key processing
  const processChromaKey = useCallback(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || video.paused || video.ended) {
      animationFrameRef.current = requestAnimationFrame(processChromaKey)
      return
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    // Match canvas size to video
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth || 640
      canvas.height = video.videoHeight || 480
    }

    // Draw video frame
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    // Get pixel data
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const data = imageData.data

    // Process each pixel
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]

      // Calculate color distance from chroma key color
      const distance = Math.sqrt(
        Math.pow(r - CHROMA_KEY.r, 2) +
        Math.pow(g - CHROMA_KEY.g, 2) +
        Math.pow(b - CHROMA_KEY.b, 2)
      )

      // If close to green, make transparent
      if (distance < CHROMA_KEY.threshold) {
        // Smooth edge based on distance
        const alpha = Math.min(255, Math.max(0, (distance / CHROMA_KEY.threshold) * 255))
        data[i + 3] = alpha * CHROMA_KEY.smoothing
      }
    }

    ctx.putImageData(imageData, 0, 0)
    animationFrameRef.current = requestAnimationFrame(processChromaKey)
  }, [])

  // Initialize HeyGen client
  useEffect(() => {
    if (!HEYGEN_API_KEY) {
      console.warn('HeyGen API key not configured')
      return
    }

    const config: HeyGenConfig = {
      apiKey: HEYGEN_API_KEY,
      avatarId: HEYGEN_AVATAR_ID,
      voiceId: '',
      voiceProvider: 'heygen',
      videoRef,
      audioRef,
    }

    heygenClient.initialize(config)

    heygenClient.on('connected', () => {
      console.log('HeyGen connected!')
      setIsConnected(true)
      setIsConnecting(false)
      // Start chroma key processing
      animationFrameRef.current = requestAnimationFrame(processChromaKey)
    })

    heygenClient.on('disconnected', () => {
      console.log('HeyGen disconnected')
      setIsConnected(false)
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    })

    heygenClient.on('speaking_start', () => setIsSpeaking(true))
    heygenClient.on('speaking_end', () => setIsSpeaking(false))
    heygenClient.on('error', (err: Error) => {
      console.error('HeyGen error:', err)
      setError(err.message)
    })

    return () => {
      heygenClient.close()
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    }
  }, [processChromaKey])

  // Get response from Warren (with fallback)
  const getWarrenResponse = useCallback(async (text: string): Promise<string> => {
    if (connectionMode === 'clawdbot') {
      try {
        return await openclawClient.sendMessage(text, sessionId)
      } catch (err: any) {
        console.warn('Clawdbot failed, trying direct API:', err.message)
        if (ANTHROPIC_API_KEY) {
          setConnectionMode('direct')
          return await openclawClient.sendDirectToAPI(text, WARREN_SOUL_PROMPT)
        }
        throw err
      }
    }
    
    if (!ANTHROPIC_API_KEY) {
      throw new Error('No Anthropic API key for direct mode')
    }
    return await openclawClient.sendDirectToAPI(text, WARREN_SOUL_PROMPT)
  }, [connectionMode, sessionId])

  // Start session
  const handleStart = useCallback(async () => {
    setIsConnecting(true)
    setError('')

    try {
      const newSessionId = `warren-${Date.now()}`
      setSessionId(newSessionId)

      // Start fetching Warren's greeting in parallel
      const greetingPromise = getWarrenResponse(
        "A user just connected to talk with you. Give a brief, warm greeting in your characteristic style."
      )

      if (HEYGEN_API_KEY) {
        const session = await heygenClient.startSession()
        console.log('HeyGen session started:', session.sessionId)
        
        // Wait for HeyGen default intro to finish
        console.log('⏳ Waiting for HeyGen default intro...')
        await new Promise(r => setTimeout(r, 7000))
      } else {
        setIsConnected(true)
        setIsConnecting(false)
      }

      // Speak Warren's greeting
      try {
        const greeting = await greetingPromise
        setTranscript(prev => [...prev, { role: 'warren', text: greeting }])
        
        if (heygenClient.isConnected()) {
          console.log('🎤 Speaking Warren greeting')
          await heygenClient.speak(greeting)
        }
      } catch (err) {
        console.error('Failed to get greeting:', err)
      }

    } catch (err: any) {
      console.error('Failed to start session:', err)
      setError(err.message || 'Failed to connect')
      setIsConnecting(false)
    }
  }, [getWarrenResponse])

  // Process user input
  const processInput = useCallback(async (text: string) => {
    if (!text.trim()) return

    setIsLoading(true)
    setError('')
    setTranscript(prev => [...prev, { role: 'user', text }])

    try {
      const response = await getWarrenResponse(text)
      
      if (!response) {
        throw new Error('No response from Warren')
      }

      setTranscript(prev => [...prev, { role: 'warren', text: response }])

      if (heygenClient.isConnected()) {
        await heygenClient.speak(response)
      }

    } catch (err: any) {
      console.error('Processing error:', err)
      setError(err.message || 'Failed to get response')
    } finally {
      setIsLoading(false)
    }
  }, [getWarrenResponse])

  // Handle form submission
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    const text = inputText.trim()
    setInputText('')
    await processInput(text)
  }, [inputText, processInput])

  // Voice input
  const startListening = useCallback(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Microphone requires HTTPS. Use localhost or enable SSL.')
      return
    }
    
    setIsListening(true)
    
    navigator.mediaDevices.getUserMedia({ audio: true })
      .then((stream) => {
        mediaRecorderRef.current = new MediaRecorder(stream)
        
        mediaRecorderRef.current.ondataavailable = (event) => {
          chunksRef.current.push(event.data)
        }
        
        mediaRecorderRef.current.onstop = async () => {
          const audioBlob = new Blob(chunksRef.current, { type: 'audio/wav' })
          chunksRef.current = []
          
          try {
            const transcribedText = await whisperClient.transcribe(audioBlob)
            if (transcribedText) {
              await processInput(transcribedText)
            }
          } catch (err) {
            console.error('Transcription error:', err)
            setError('Failed to transcribe audio')
          }
        }
        
        mediaRecorderRef.current.start()
      })
      .catch((err) => {
        console.error('Microphone error:', err)
        setError('Failed to access microphone')
        setIsListening(false)
      })
  }, [processInput])

  const stopListening = useCallback(() => {
    if (mediaRecorderRef.current?.state !== 'inactive') {
      mediaRecorderRef.current?.stop()
    }
    setIsListening(false)
  }, [])

  const toggleListening = useCallback(() => {
    isListening ? stopListening() : startListening()
  }, [isListening, startListening, stopListening])

  // Disconnect
  const handleDisconnect = useCallback(() => {
    heygenClient.close()
    setIsConnected(false)
    setTranscript([])
    openclawClient.clearHistory()
  }, [])

  // Skip/interrupt
  const handleSkip = useCallback(async () => {
    await heygenClient.interrupt()
  }, [])

  return (
    <div className="app-container">
      {/* HeyGen video (hidden, processed via canvas) */}
      <video ref={videoRef} autoPlay playsInline style={{ display: 'none' }} />
      <audio ref={audioRef} autoPlay />
      
      {/* Video container - left side */}
      <div className="video-container">
        {isConnected ? (
          <canvas ref={canvasRef} className="chroma-canvas" />
        ) : (
          <div className="avatar-placeholder">
            <span>🎩</span>
            <p>Warren Buffett</p>
          </div>
        )}
      </div>

      {/* Speaking indicator */}
      {isSpeaking && (
        <div className="speaking-indicator">
          <span>Warren is speaking...</span>
          <button onClick={handleSkip} className="skip-button">Skip ⏭️</button>
        </div>
      )}

      {/* Mode indicator */}
      <div className="mode-indicator">
        {connectionMode === 'direct' ? '🔌 Direct API' : '🤖 Clawdbot'}
      </div>

      {/* Right side content */}
      <div className="content-area">
        {/* Transcript */}
        {transcript.length > 0 && (
          <div className="transcript-container">
            {transcript.slice(-4).map((msg, idx) => (
              <div key={idx} className={`message ${msg.role}`}>
                <span className="role">{msg.role === 'warren' ? '🎩 Warren' : '👤 You'}:</span>
                <span className="text">{msg.text}</span>
              </div>
            ))}
          </div>
        )}

        {/* Input or Start button */}
        {isConnected ? (
          <form onSubmit={handleSubmit} className="input-form">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Enter prompt..."
              disabled={isLoading || isSpeaking}
              className="text-input"
            />
            <button
              type="submit"
              disabled={isLoading || !inputText.trim() || isSpeaking}
              className="send-button"
            >
              {isLoading ? '⏳' : '➡️'}
            </button>
            {OPENAI_API_KEY && (
              <button
                type="button"
                onClick={toggleListening}
                disabled={isLoading || isSpeaking}
                className={`mic-button ${isListening ? 'listening' : ''}`}
              >
                {isListening ? '🔴' : '🎤'}
              </button>
            )}
            <button
              type="button"
              onClick={handleDisconnect}
              className="disconnect-button"
            >
              ✕
            </button>
          </form>
        ) : (
          <div className="start-container">
            {isConnecting ? (
              <div className="connecting">
                <span>Connecting to Warren...</span>
              </div>
            ) : (
              <button onClick={handleStart} className="start-button">
                <span>🎩</span>
                <span>Talk with Warren Buffett</span>
              </button>
            )}
          </div>
        )}

        {/* Invite text */}
        <p className="invite-text">
          Would you like to invite a family member to this conversation?
        </p>
      </div>

      {/* Error display */}
      {error && (
        <div className="error-message">
          {error}
          <button onClick={() => setError('')}>✕</button>
        </div>
      )}
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
