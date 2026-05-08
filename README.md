# Frontend Chat

Standalone React chat UI with no login and no backend dependency.

## Setup

1. `cd frontprij-master`
2. Copy `.env.example` to `.env`
3. Set `VITE_GROQ_API_KEY`
4. `npm install`
5. `npm run dev`

## Notes

- The active conversation is cached in `localStorage`
- `Nouvelle convo` clears the cached thread and starts fresh
- Requests are sent directly from the browser to Groq's OpenAI-compatible API
- Do not commit `.env` or `dist/`: Vite injects `VITE_*` values into the browser bundle at build time
