# 4ver AI: Warren Buffett Live Avatar

**HeyGen Interactive Avatar v2 + OpenClaw Brain + ElevenLabs Voice**

A live, interactive video avatar of Warren Buffett powered by:
- **HeyGen Interactive Avatar v2** — Real-time video avatar streaming
- **OpenClaw (Clawdbot)** — AI brain with Warren Buffett's persona
- **ElevenLabs** — Voice cloning for authentic Warren voice

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         USER INTERFACE                              │
│                    (React + WebRTC Video)                           │
└─────────────────────────────────────────────────────────────────────┘
                                 │
                    ┌────────────┴────────────┐
                    │                         │
                    ▼                         ▼
           ┌───────────────┐         ┌───────────────┐
           │   SPEECH IN   │         │  VIDEO OUT    │
           │   (Whisper)   │         │   (HeyGen)    │
           └───────┬───────┘         └───────▲───────┘
                   │                         │
                   ▼                         │
         ┌─────────────────┐                 │
         │   OPENCLAW      │                 │
         │   (AI BRAIN)    │                 │
         │                 │                 │
         │  ┌───────────┐  │                 │
         │  │ SOUL.md   │  │                 │
         │  │ (Warren   │  │                 │
         │  │  Buffett) │  │                 │
         │  └───────────┘  │                 │
         └────────┬────────┘                 │
                  │                          │
                  ▼                          │
         ┌─────────────────┐                 │
         │   ELEVENLABS    │─────────────────┘
         │   (TTS Voice)   │
         └─────────────────┘
```

---

## Flow

1. **User speaks** → Browser captures audio
2. **Whisper** transcribes speech to text
3. **OpenClaw** processes with Warren Buffett SOUL.md → generates response
4. **ElevenLabs** converts response to audio (Warren's cloned voice)
5. **HeyGen** receives audio → renders lip-synced video avatar
6. **User sees** Warren Buffett speaking the response

---

## Prerequisites

### API Keys Required
```env
VITE_HEYGEN_API_KEY=your_heygen_api_key
VITE_OPENCLAW_API_KEY=your_openclaw_api_key
VITE_ELEVENLABS_API_KEY=your_elevenlabs_api_key
VITE_OPENAI_API_KEY=your_openai_api_key  # For Whisper
```

### HeyGen Setup
1. Create account at [HeyGen](https://heygen.com)
2. Create an Interactive Avatar (or use existing)
3. Get your Avatar ID and API key

### OpenClaw Setup
1. Install Clawdbot: `npm install -g clawdbot`
2. Configure with your API key
3. Create a Warren Buffett agent with SOUL.md

### ElevenLabs Setup
1. Create account at [ElevenLabs](https://elevenlabs.io)
2. Clone Warren Buffett's voice (or use a close match)
3. Get Voice ID and API key

---

## Installation

```bash
# Clone repository
git clone https://github.com/4ver-ai/warren-buffett-avatar
cd warren-buffett-avatar

# Install dependencies
pnpm install

# Copy environment variables
cp .env.example .env
# Edit .env with your API keys

# Start development server
pnpm dev
```

---

## Project Structure

```
warren-buffett-avatar/
├── src/
│   ├── main.tsx              # Main React app
│   ├── HeyGenClient.ts       # HeyGen Interactive Avatar client
│   ├── OpenClawClient.ts     # OpenClaw/Clawdbot API client
│   ├── ElevenLabsClient.ts   # ElevenLabs TTS client
│   ├── WhisperClient.ts      # Speech-to-text client
│   └── styles.css
├── persona/
│   └── SOUL.md               # Warren Buffett persona
├── public/
│   └── warren-bg.jpg         # Background image
├── .env.example
├── package.json
└── README.md
```

---

## HeyGen Interactive Avatar v2 API

### Starting a Session
```typescript
const response = await fetch('https://api.heygen.com/v1/interactive_avatar.new', {
  method: 'POST',
  headers: {
    'x-api-key': HEYGEN_API_KEY,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    avatar_id: AVATAR_ID,
    voice: {
      voice_id: ELEVENLABS_VOICE_ID,
      provider: 'elevenlabs'
    }
  })
});
```

### Sending Text to Speak
```typescript
await fetch('https://api.heygen.com/v1/interactive_avatar.speak', {
  method: 'POST',
  headers: {
    'x-api-key': HEYGEN_API_KEY,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    session_id: sessionId,
    text: warrenResponse,
    voice_settings: {
      stability: 0.5,
      similarity_boost: 0.75
    }
  })
});
```

---

## OpenClaw Integration

### Option A: Direct API
```typescript
const response = await fetch('https://api.clawd.bot/v1/chat', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${OPENCLAW_API_KEY}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    agent_id: 'warren-buffett',
    message: userInput,
    session_id: sessionId
  })
});
```

### Option B: Via Clawdbot Gateway
```typescript
// If running local Clawdbot gateway
const response = await fetch('http://localhost:3033/api/message', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    channel: 'api',
    text: userInput,
    sessionKey: sessionId
  })
});
```

---

## Voice Cloning (ElevenLabs)

### Recommended Warren Buffett Voice Training
1. Collect 30+ minutes of clean Warren Buffett audio:
   - CNBC interviews
   - Berkshire annual meeting Q&As
   - HBO documentary clips
   
2. Upload to ElevenLabs Professional Voice Clone

3. Fine-tune settings:
   ```json
   {
     "stability": 0.5,
     "similarity_boost": 0.75,
     "style": 0.4,
     "use_speaker_boost": true
   }
   ```

---

## Usage

1. **Start the app** → Click "Start" to initialize HeyGen session
2. **Type or speak** → Enter message or click mic
3. **Watch Warren respond** → See/hear the avatar reply
4. **Conversation continues** → Full context maintained

---

## Customization

### Change Persona
Replace `persona/SOUL.md` with a different subject's persona.

### Change Avatar
Update `HEYGEN_AVATAR_ID` to a different HeyGen avatar (create custom or use stock).

### Change Voice
Update `ELEVENLABS_VOICE_ID` to a different voice clone.

---

## Troubleshooting

### HeyGen Connection Issues
- Check API key validity
- Ensure avatar_id exists in your account
- Check WebRTC browser support

### Slow Responses
- OpenClaw response time depends on model
- Consider using streaming for faster perceived response
- ElevenLabs Turbo v2 is faster than standard

### Voice Quality
- Ensure 16kHz PCM audio format
- Check ElevenLabs voice settings
- More training data = better voice clone

---

## License

MIT License - See LICENSE file

---

## Credits

- **HeyGen** - Interactive Avatar technology
- **OpenClaw/Clawdbot** - AI agent framework
- **ElevenLabs** - Voice synthesis
- **4ver AI** - Legacy avatar concept

*"I tap-dance to work every day."* — Warren Buffett
