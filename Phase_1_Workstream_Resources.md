# Phase 1: Resources & Staffing

**Owner:** Kevin
**Status:** 🟡 Draft
**Approvers:** Rob, Kevin

---

## Objectives

1. Map required personnel, budget, and technology for Phase 1
2. Identify dependencies and risks
3. Define staffing plan and role assignments
4. Establish budget framework and cost tracking

## Resource Categories

### Personnel

| Role | Current | Needed | Notes |
|------|---------|--------|-------|
| Project Lead | Rob | — | Overall direction and comms |
| Technical Lead | Kevin | — | Architecture, integrations |
| AI/ML Engineer | — | 1 | Voice cloning, personality modeling |
| Frontend Developer | — | 1 | Prototype UI (Vite/React/TS) |
| UX Designer | — | 1 (part-time) | Onboarding flow, accessibility |
| Content/Narrative | — | 1 (part-time) | Warren Buffett POC content |

### Technology & Infrastructure

| Resource | Provider | Est. Cost/mo | Notes |
|----------|----------|-------------|-------|
| LLM API (Claude/GPT) | Anthropic/OpenAI | $200-500 | Conversation engine |
| Voice Synthesis | ElevenLabs | $100-300 | Voice cloning |
| Avatar Video | HeyGen | TBD | Digital twin video |
| Hosting | Vercel/AWS | $50-200 | Prototype hosting |
| Vector DB | Pinecone/Weaviate | $50-100 | Memory storage |
| OpenClaw | Self-hosted | Infrastructure | Agent orchestration |

### Budget Summary

| Category | Estimate (Month 1) |
|----------|-------------------|
| Personnel (contractors) | $5,000–$15,000 |
| Technology & APIs | $500–$1,200 |
| Infrastructure | $100–$400 |
| **Total** | **$5,600–$16,600** |

## Deliverables

- [ ] Staffing plan with role descriptions
- [ ] Technology stack finalized
- [ ] Budget framework (Month 1)
- [ ] Vendor/API selection and accounts set up
- [ ] Risk register (dependencies, bottlenecks)

## Agent Support

- `business_sustainability_agent`: Budget tracking, pricing models
- `trust_architect`: Vendor security review, data handling

## Tasks

| Task | Owner | Due | Status |
|------|-------|-----|--------|
| Finalize tech stack selection | Kevin | 2/19 | ⬜ |
| Set up API accounts (HeyGen, ElevenLabs) | Kevin | 2/19 | ⬜ |
| Draft staffing plan | Kevin | 2/20 | ⬜ |
| Budget framework v1 | Kevin | 2/20 | ⬜ |
| Risk register | Kevin | 2/21 | ⬜ |

## Notes

- Keep costs lean for Phase 1; scale in Phase 2
- Prioritize API-based solutions over custom builds where possible
