# 4ver AI Deployment Guide

## Solving Rate Limits

The main issue: Claude Opus has a **30,000 tokens/minute** rate limit. When multiple sessions compete for the same API key, they block each other.

---

## Solution 1: Use Separate API Keys (Recommended)

Give Warren his own Anthropic API key so he doesn't compete with other sessions.

### Setup on Clawdbot Host

```bash
# Create Warren-specific environment
export WARREN_ANTHROPIC_API_KEY=sk-ant-your-separate-key

# Or in ~/.clawdbot/config.yaml
agents:
  warren-buffett:
    model: anthropic/claude-sonnet-4
    apiKey: ${WARREN_ANTHROPIC_API_KEY}
```

---

## Solution 2: Use Claude Sonnet for Avatar

Sonnet has **higher rate limits** and is faster for conversational responses.

### Enable Sonnet in Clawdbot Config

Edit `~/.clawdbot/config.yaml`:

```yaml
models:
  allowed:
    - anthropic/claude-opus-4-5
    - anthropic/claude-sonnet-4  # Add this
    
agents:
  warren-buffett:
    model: anthropic/claude-sonnet-4
```

Restart Clawdbot:
```bash
clawdbot gateway restart
```

---

## Solution 3: Direct API Mode (Bypass Clawdbot)

The integration code includes a fallback that calls Claude API directly.

### Setup

Add to `.env`:
```env
VITE_ANTHROPIC_API_KEY=sk-ant-your-api-key
VITE_USE_DIRECT_API=true
```

The code will:
1. Try Clawdbot first
2. Fall back to direct API if rate limited
3. Use Sonnet for better throughput

---

## Solution 4: Request Queue (Built-in)

The `OpenClawClient` now includes:

- **Message queuing** — requests wait in line
- **Automatic retry** — 3 retries with exponential backoff
- **Minimum interval** — 2 seconds between requests
- **Rate limit detection** — recognizes 429 errors

This handles burst traffic gracefully.

---

## Production Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     PRODUCTION SETUP                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   ┌─────────────┐     ┌─────────────────────────────────────┐  │
│   │   HeyGen    │     │         CLAWDBOT INSTANCE           │  │
│   │   Avatar    │────▶│  ┌───────────────────────────────┐  │  │
│   │   App       │     │  │     Warren Buffett Agent      │  │  │
│   └─────────────┘     │  │  ┌─────────────────────────┐  │  │  │
│                       │  │  │      SOUL.md            │  │  │  │
│                       │  │  │   (System Prompt)       │  │  │  │
│                       │  │  └─────────────────────────┘  │  │  │
│                       │  │                               │  │  │
│                       │  │  Model: claude-sonnet-4       │  │  │
│                       │  │  API Key: separate key        │  │  │
│                       │  └───────────────────────────────┘  │  │
│                       └─────────────────────────────────────┘  │
│                                      │                          │
│                                      ▼                          │
│                       ┌─────────────────────────────────────┐  │
│                       │        ANTHROPIC API                │  │
│                       │   (Sonnet - higher rate limits)     │  │
│                       └─────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Quick Start for Production

### 1. Configure Clawdbot Agent

Create `~/.clawdbot/agents/warren-buffett/`:

```bash
mkdir -p ~/.clawdbot/agents/warren-buffett
```

Copy files:
```bash
cp persona/SOUL.md ~/.clawdbot/agents/warren-buffett/
cp clawdbot-setup/agent.yaml ~/.clawdbot/agents/warren-buffett/
```

### 2. Agent Configuration

`~/.clawdbot/agents/warren-buffett/agent.yaml`:

```yaml
name: warren-buffett
displayName: Warren Buffett
model: anthropic/claude-sonnet-4

# Use SOUL.md as system prompt
systemPromptFile: ./SOUL.md

# Optimize for conversation
settings:
  maxResponseLength: 500
  contextMessages: 20
  
# Enable API access
channels:
  api:
    enabled: true
```

### 3. Start the Agent

```bash
clawdbot gateway restart
```

### 4. Test

```bash
curl -X POST http://localhost:3033/api/message \
  -H "Content-Type: application/json" \
  -d '{
    "agentId": "warren-buffett",
    "text": "Hello Warren, what advice do you have for young investors?",
    "sessionKey": "test-session"
  }'
```

### 5. Connect HeyGen App

Update `.env`:
```env
VITE_OPENCLAW_BASE_URL=http://localhost:3033
VITE_OPENCLAW_AGENT_ID=warren-buffett
```

---

## Monitoring

### Check Rate Limit Status

```bash
# View Clawdbot logs
clawdbot logs -f

# Check for 429 errors
clawdbot logs | grep -i "rate"
```

### Queue Status (In App)

```typescript
const client = new OpenClawClient(...)
console.log(client.getQueueStatus())
// { pending: 0, isProcessing: false }
```

---

## Scaling for Multiple Users

For production with many simultaneous users:

1. **Use Sonnet** — 5x higher rate limits than Opus
2. **Multiple API keys** — Load balance across keys
3. **Response caching** — Cache common questions
4. **Queue management** — Limit concurrent requests

```typescript
// Example: Rate limit aware config
const client = new OpenClawClient(apiKey, 'warren-buffett', baseUrl)
client.minRequestInterval = 1000  // 1 second minimum
client.maxRetries = 5             // More retries for production
```

---

## Troubleshooting

### "429 Rate Limit" Errors

1. Wait 60 seconds for limit to reset
2. Switch to Sonnet model
3. Use separate API key for Warren
4. Check other sessions aren't competing

### "Model not allowed" 

Add model to Clawdbot config:
```yaml
models:
  allowed:
    - anthropic/claude-sonnet-4
```

### Warren Not Responding in Character

1. Verify SOUL.md is loaded as system prompt
2. Check agent.yaml points to correct file
3. Test with direct API to isolate issue

---

## Next Steps

1. ✅ Rate limit handling (built into client)
2. ✅ Retry logic (exponential backoff)
3. ✅ Direct API fallback
4. 🔲 Configure Sonnet on your Clawdbot host
5. 🔲 Test end-to-end with HeyGen
6. 🔲 Deploy to production
