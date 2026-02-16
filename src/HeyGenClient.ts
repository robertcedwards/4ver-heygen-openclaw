import { EventEmitter } from 'eventemitter3'

export interface HeyGenConfig {
  apiKey: string
  avatarId: string
  voiceId: string
  voiceProvider: 'elevenlabs' | 'heygen'
  videoRef: React.RefObject<HTMLVideoElement>
  audioRef: React.RefObject<HTMLAudioElement>
}

export interface HeyGenSession {
  sessionId: string
  accessToken: string
  url: string
  sdp?: RTCSessionDescriptionInit
  iceServers?: RTCIceServer[]
}

export class HeyGenClient extends EventEmitter {
  private config: HeyGenConfig | null = null
  private session: HeyGenSession | null = null
  private pc: RTCPeerConnection | null = null
  private speakingTimer: ReturnType<typeof setTimeout> | null = null
  private currentTaskId: string | null = null
  
  private readonly API_BASE = '/heygen-api/v1'

  constructor() {
    super()
  }

  initialize(config: HeyGenConfig): void {
    this.config = config
    console.log('HeyGen client initialized')
  }

  async startSession(): Promise<HeyGenSession> {
    if (!this.config) {
      throw new Error('Client not initialized')
    }

    try {
      const response = await fetch(`${this.API_BASE}/streaming.new`, {
        method: 'POST',
        headers: {
          'x-api-key': this.config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          avatar_id: this.config.avatarId,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || `Failed to create session: ${response.status}`)
      }

      const data = await response.json()
      console.log('Session created:', data)
      
      this.session = {
        sessionId: data.data.session_id,
        accessToken: data.data.access_token,
        url: data.data.url,
        sdp: data.data.sdp,
        iceServers: this.parseIceServers(data.data.ice_servers2 || []),
      }

      await this.connectWebRTC()
      return this.session
    } catch (error) {
      console.error('Failed to start session:', error)
      this.emit('error', error)
      throw error
    }
  }

  private parseIceServers(servers: any[]): RTCIceServer[] {
    return servers.map(server => ({
      urls: server.urls,
      username: server.username,
      credential: server.credential,
    }))
  }

  private async connectWebRTC(): Promise<void> {
    if (!this.session || !this.config) {
      throw new Error('No active session')
    }

    const iceServers: RTCIceServer[] = [
      { urls: 'stun:stun.l.google.com:19302' },
      ...(this.session.iceServers || []),
    ]

    this.pc = new RTCPeerConnection({ iceServers })

    this.pc.ontrack = (event) => {
      console.log('Received track:', event.track.kind)
      
      if (event.track.kind === 'video' && this.config?.videoRef.current) {
        this.config.videoRef.current.srcObject = event.streams[0]
        this.config.videoRef.current.play().catch(console.error)
      } else if (event.track.kind === 'audio' && this.config?.audioRef.current) {
        this.config.audioRef.current.srcObject = event.streams[0]
        this.config.audioRef.current.play().catch(console.error)
      }
    }

    this.pc.onconnectionstatechange = () => {
      console.log('Connection state:', this.pc?.connectionState)
      
      if (this.pc?.connectionState === 'connected') {
        this.emit('connected')
      } else if (this.pc?.connectionState === 'disconnected' || 
                 this.pc?.connectionState === 'failed') {
        this.emit('disconnected')
      }
    }

    this.pc.onicecandidate = async (event) => {
      if (event.candidate) {
        console.log('Sending ICE candidate')
        try {
          await fetch(`${this.API_BASE}/streaming.ice`, {
            method: 'POST',
            headers: {
              'x-api-key': this.config!.apiKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              session_id: this.session!.sessionId,
              candidate: event.candidate.toJSON(),
            }),
          })
        } catch (err) {
          console.error('Failed to send ICE candidate:', err)
        }
      }
    }

    if (this.session.sdp) {
      console.log('Setting remote description (offer)')
      await this.pc.setRemoteDescription(new RTCSessionDescription({
        type: this.session.sdp.type || 'offer',
        sdp: this.session.sdp.sdp,
      }))

      console.log('Creating answer')
      const answer = await this.pc.createAnswer()
      await this.pc.setLocalDescription(answer)

      console.log('Sending answer to HeyGen')
      const startResponse = await fetch(`${this.API_BASE}/streaming.start`, {
        method: 'POST',
        headers: {
          'x-api-key': this.config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          session_id: this.session.sessionId,
          sdp: {
            type: 'answer',
            sdp: answer.sdp,
          },
        }),
      })

      if (!startResponse.ok) {
        const error = await startResponse.json().catch(() => ({}))
        console.error('Start response error:', error)
        throw new Error(error.message || `Failed to start: ${startResponse.status}`)
      }
      
      console.log('WebRTC connection initiated')
    } else {
      throw new Error('No SDP offer received from HeyGen')
    }
  }

  /**
   * Estimate speaking duration based on text length
   * ~150 words per minute, ~5 chars per word = ~750 chars per minute
   * Add buffer for processing delay
   */
  private estimateDuration(text: string): number {
    const charsPerMinute = 700
    const minDuration = 2000 // At least 2 seconds
    const bufferMs = 1500 // Buffer for processing
    
    const estimated = (text.length / charsPerMinute) * 60 * 1000
    return Math.max(minDuration, estimated) + bufferMs
  }

  /**
   * Make the avatar speak text
   */
  async speak(text: string): Promise<void> {
    if (!this.session || !this.config) {
      console.error('speak() called but no session!')
      throw new Error('No active session')
    }

    console.log('🎤 Sending to avatar:', text.substring(0, 100) + '...')

    // Clear any existing timer
    if (this.speakingTimer) {
      clearTimeout(this.speakingTimer)
      this.speakingTimer = null
    }

    try {
      this.emit('speaking_start')

      const response = await fetch(`${this.API_BASE}/streaming.task`, {
        method: 'POST',
        headers: {
          'x-api-key': this.config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          session_id: this.session.sessionId,
          text: text,
          task_type: 'repeat',
        }),
      })

      const data = await response.json()
      console.log('🎤 Speak response:', data)

      if (!response.ok) {
        this.emit('speaking_end')
        throw new Error(data.message || 'Failed to speak')
      }

      // Store task ID if available for potential polling
      this.currentTaskId = data.data?.task_id || null

      // If response includes duration_ms, use that; otherwise estimate
      const duration = data.data?.duration_ms || this.estimateDuration(text)
      console.log(`🎤 Estimated speaking duration: ${duration}ms`)

      // Set timer to emit speaking_end
      this.speakingTimer = setTimeout(() => {
        console.log('🎤 Speaking timer complete')
        this.emit('speaking_end')
        this.currentTaskId = null
      }, duration)

    } catch (error) {
      console.error('🎤 Failed to speak:', error)
      this.emit('speaking_end')
      throw error
    }
  }

  /**
   * Force end speaking state (for manual override)
   */
  endSpeaking(): void {
    if (this.speakingTimer) {
      clearTimeout(this.speakingTimer)
      this.speakingTimer = null
    }
    this.emit('speaking_end')
  }

  async interrupt(): Promise<void> {
    if (!this.session || !this.config) return

    // Clear speaking timer
    if (this.speakingTimer) {
      clearTimeout(this.speakingTimer)
      this.speakingTimer = null
    }

    try {
      await fetch(`${this.API_BASE}/streaming.interrupt`, {
        method: 'POST',
        headers: {
          'x-api-key': this.config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          session_id: this.session.sessionId,
        }),
      })
      this.emit('speaking_end')
      this.currentTaskId = null
    } catch (error) {
      console.error('Failed to interrupt:', error)
    }
  }

  async close(): Promise<void> {
    // Clear timers
    if (this.speakingTimer) {
      clearTimeout(this.speakingTimer)
      this.speakingTimer = null
    }

    if (this.session && this.config) {
      try {
        await fetch(`${this.API_BASE}/streaming.stop`, {
          method: 'POST',
          headers: {
            'x-api-key': this.config.apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            session_id: this.session.sessionId,
          }),
        })
      } catch (error) {
        console.error('Failed to stop session:', error)
      }
    }

    this.pc?.close()
    this.pc = null
    this.session = null
    this.emit('disconnected')
  }

  getSession(): HeyGenSession | null {
    return this.session
  }

  isConnected(): boolean {
    return this.pc?.connectionState === 'connected'
  }
}
