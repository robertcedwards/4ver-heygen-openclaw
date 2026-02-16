/**
 * Whisper Client
 * 
 * Handles speech-to-text transcription via OpenAI's Whisper API.
 */
export class WhisperClient {
  private apiKey: string
  private model: string

  constructor(apiKey: string, model: string = 'whisper-1') {
    this.apiKey = apiKey
    this.model = model
  }

  /**
   * Transcribe audio blob to text
   */
  async transcribe(audioBlob: Blob): Promise<string> {
    const formData = new FormData()
    formData.append('file', audioBlob, 'audio.wav')
    formData.append('model', this.model)
    formData.append('language', 'en')

    const response = await fetch('/openai-api/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: formData,
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error?.message || 'Transcription failed')
    }

    const data = await response.json()
    return data.text || ''
  }

  /**
   * Transcribe with timestamps (for longer audio)
   */
  async transcribeWithTimestamps(audioBlob: Blob): Promise<{
    text: string
    segments: Array<{ start: number; end: number; text: string }>
  }> {
    const formData = new FormData()
    formData.append('file', audioBlob, 'audio.wav')
    formData.append('model', this.model)
    formData.append('response_format', 'verbose_json')
    formData.append('timestamp_granularities[]', 'segment')

    const response = await fetch('/openai-api/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: formData,
    })

    if (!response.ok) {
      throw new Error('Transcription failed')
    }

    const data = await response.json()
    return {
      text: data.text,
      segments: data.segments || [],
    }
  }
}
