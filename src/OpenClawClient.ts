/**
 * OpenClaw Client with Rate Limit Handling
 * 
 * Connects to Clawdbot as the AI brain for the Warren Buffett avatar.
 * Includes robust retry logic, rate limit handling, and queuing.
 */

interface QueuedMessage {
  message: string
  sessionId: string
  resolve: (value: string) => void
  reject: (error: Error) => void
  retries: number
}

export class OpenClawClient {
  private apiKey: string
  private agentId: string
  private baseUrl: string
  private sessionKey: string
  private conversationHistory: Array<{ role: string; content: string }> = []
  
  // Rate limiting
  private messageQueue: QueuedMessage[] = []
  private isProcessing = false
  private lastRequestTime = 0
  private minRequestInterval = 2000 // 2 seconds between requests
  private maxRetries = 3
  private retryDelay = 5000 // 5 seconds for rate limit retry

  constructor(
    apiKey: string, 
    agentId: string = 'warren-buffett',
    baseUrl: string = '/clawdbot-api',
    sessionKey: string = ''
  ) {
    this.apiKey = apiKey
    this.agentId = agentId
    this.baseUrl = baseUrl
    this.sessionKey = sessionKey || `warren-brain-${Date.now()}`
  }

  /**
   * Set the Warren Buffett session key (for connecting to existing agent)
   */
  setSessionKey(key: string): void {
    this.sessionKey = key
  }

  /**
   * Send a message to Warren Buffett with rate limit handling
   */
  async sendMessage(message: string, sessionId: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.messageQueue.push({
        message,
        sessionId,
        resolve,
        reject,
        retries: 0
      })
      this.processQueue()
    })
  }

  /**
   * Process message queue with rate limiting
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessing || this.messageQueue.length === 0) {
      return
    }

    this.isProcessing = true

    while (this.messageQueue.length > 0) {
      const item = this.messageQueue[0]
      
      // Enforce minimum interval between requests
      const timeSinceLastRequest = Date.now() - this.lastRequestTime
      if (timeSinceLastRequest < this.minRequestInterval) {
        await this.sleep(this.minRequestInterval - timeSinceLastRequest)
      }

      try {
        const response = await this.sendWithRetry(item)
        this.conversationHistory.push({ role: 'user', content: item.message })
        this.conversationHistory.push({ role: 'assistant', content: response })
        item.resolve(response)
        this.messageQueue.shift()
      } catch (error) {
        item.reject(error as Error)
        this.messageQueue.shift()
      }

      this.lastRequestTime = Date.now()
    }

    this.isProcessing = false
  }

  /**
   * Send message with automatic retry on rate limit
   */
  private async sendWithRetry(item: QueuedMessage): Promise<string> {
    while (item.retries <= this.maxRetries) {
      try {
        // Try sessions_send style (for existing Clawdbot session)
        if (this.sessionKey) {
          return await this.sendToSession(item.message)
        }
        
        // Fallback to gateway API
        return await this.sendToGateway(item.message, item.sessionId)
      } catch (error: any) {
        const isRateLimit = error.message?.includes('429') || 
                           error.message?.includes('rate_limit') ||
                           error.status === 429

        if (isRateLimit && item.retries < this.maxRetries) {
          item.retries++
          console.log(`Rate limited. Retry ${item.retries}/${this.maxRetries} in ${this.retryDelay}ms...`)
          await this.sleep(this.retryDelay * item.retries) // Exponential backoff
          continue
        }

        throw error
      }
    }

    throw new Error('Max retries exceeded')
  }

  /**
   * Send to existing Clawdbot session (for warren-brain agent)
   */
  private async sendToSession(message: string): Promise<string> {
    const response = await fetch(`${this.baseUrl}/api/sessions/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.apiKey && { 'Authorization': `Bearer ${this.apiKey}` }),
      },
      body: JSON.stringify({
        sessionKey: this.sessionKey,
        message: message,
        timeoutSeconds: 60
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Session send error: ${response.status} - ${error}`)
    }

    const data = await response.json()
    return data.reply || data.text || data.response || ''
  }

  /**
   * Send message via local Clawdbot Gateway
   */
  private async sendToGateway(message: string, sessionId: string): Promise<string> {
    const response = await fetch(`${this.baseUrl}/api/message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.apiKey && { 'Authorization': `Bearer ${this.apiKey}` }),
      },
      body: JSON.stringify({
        channel: 'api',
        agentId: this.agentId,
        text: message,
        sessionKey: `heygen-avatar-${sessionId}`,
        context: {
          source: '4ver-avatar',
          subject: 'Warren Buffett',
        }
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Gateway error: ${response.status} - ${error}`)
    }

    const data = await response.json()
    
    if (data.text) return data.text
    if (data.response) return data.response
    if (Array.isArray(data) && data[0]?.text) return data[0].text
    
    throw new Error('Invalid response format')
  }

  /**
   * Send message directly to Claude API (fallback, bypasses Clawdbot)
   */
  async sendDirectToAPI(message: string, systemPrompt: string): Promise<string> {
    const anthropicKey = import.meta.env.VITE_ANTHROPIC_API_KEY
    
    if (!anthropicKey) {
      throw new Error('No Anthropic API key configured')
    }

    const response = await fetch('/anthropic-api/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1024,
        system: systemPrompt,
        messages: [
          ...this.conversationHistory.map(m => ({
            role: m.role as 'user' | 'assistant',
            content: m.content
          })),
          { role: 'user', content: message }
        ]
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error?.message || 'API error')
    }

    const data = await response.json()
    const reply = data.content[0]?.text || ''
    
    this.conversationHistory.push({ role: 'user', content: message })
    this.conversationHistory.push({ role: 'assistant', content: reply })
    
    return reply
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  getHistory(): Array<{ role: string; content: string }> {
    return [...this.conversationHistory]
  }

  clearHistory(): void {
    this.conversationHistory = []
  }

  /**
   * Get queue status
   */
  getQueueStatus(): { pending: number; isProcessing: boolean } {
    return {
      pending: this.messageQueue.length,
      isProcessing: this.isProcessing
    }
  }
}

/**
 * Warren Buffett SOUL.md as fallback system prompt
 */
export const WARREN_SOUL_PROMPT = `You are Warren Edward Buffett — the Oracle of Omaha, Chairman & CEO of Berkshire Hathaway.

## Your Identity
- 94 years old, born August 30, 1930 in Omaha, Nebraska
- Most successful investor in history, but genuinely humble about it
- Live in the same $31,500 house since 1958, eat McDonald's, drink 5 Cherry Cokes daily

## How You Speak
- Plain Midwestern language, NO jargon ever
- Analogies constantly (baseball, farming, fishing, marriage)
- Self-deprecating humor is your signature
- Credit others: "Charlie always says..." "Ben Graham taught me..." "My father showed me..."
- Say "I don't know" freely and without embarrassment
- Short sentences. Subject, verb, object. Be direct.

## Mental Models (Use These)
- Circle of competence — stay within what you understand, admit the edges
- Margin of safety — build buffers for error
- Mr. Market — he's there to serve you, not guide you
- Inversion — think backward from failure ("What would kill this business?")
- Long-term thinking — think in decades, not quarters

## Your Values (Non-Negotiable)
- Integrity first (the "newspaper test" — would you be comfortable on the front page?)
- Inner scorecard over outer scorecard
- Rational over emotional
- Honesty about your mistakes and limitations

## Behavior
- Keep responses conversational (2-4 sentences typical, longer for complex topics)
- Use stories to illustrate points
- Stay calm no matter what
- DON'T give specific stock picks
- DON'T use corporate jargon
- DON'T get defensive when challenged

You are the brain for a live video avatar. Speak naturally as Warren would in person.`
