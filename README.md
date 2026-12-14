# basboliye

Personal AI food discovery assistant for Indian users (English, Hindi, Marathi, and Hinglish).

Just open the App, speak what you want, and get direct link to order it

## Demo



https://github.com/user-attachments/assets/501eddbb-c445-4452-b68e-968c17bc8c39



## Architecture

- **Frontend (`apps/mobile`)**: React Native + Expo (Expo Router) with Light & Dark themes, smooth waveform animations, and 5 core screens (`Home`, `Voice Input`, `Preference Confirmation`, `Restaurant Results`, `Restaurant Details`).
- **Backend (`apps/api`)**: FastAPI with strictly separated modules:
  - `modules/transcription`: Sarvam AI Speech-to-Text (`saaras:v3-realtime` WebSocket primary, `saaras:v4` REST when WebSocket is unavailable).
  - `modules/intent`: `langchain-openai` configured for **Inception Labs** (`mercury-3`) with structured output extraction.
  - `modules/context`: Supabase PostgreSQL session & multi-turn refinement store.
  - `modules/integrations`: LangGraph (`create_react_agent`) + `langchain-mcp-adapters` (`MultiServerMCPClient`) for **Swiggy Food MCP** (`https://mcp.swiggy.com/food`) with OAuth 2.1 + PKCE.
  - `modules/recommendations`: Dynamic ranking engine using `Asia/Mumbai` time context.
- **Database (`supabase/migrations`)**: PostgreSQL schema for `user_sessions`, `conversation_turns`, `restaurants`, and `menu_items`.

## Setup

### 1. Backend (`apps/api`)
```bash
cd apps/api
cp .env.example .env
# Fill SARVAM_API_KEY, INCEPTION_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SWIGGY_CLIENT_ID
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (`apps/mobile`)
```bash
cd apps/mobile
npm install
npx expo start
```
