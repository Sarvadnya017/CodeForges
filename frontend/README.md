# BriefReady — AI-Powered Project Requirement Clarification

BriefReady takes a messy client project brief and turns it into a structured
requirement report: a summary, confirmed requirements, points that still need
clarification, a deliverables checklist and ready-to-send clarification
questions.

This repository contains the **React frontend only**. It talks to a separate
Flask backend that exposes a `POST /generate` endpoint.

## Tech stack

- React 18 + Vite + TypeScript
- Tailwind CSS
- lucide-react icons

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the Flask backend (your separate project) so it is listening on
   `http://127.0.0.1:5000`.

3. Start the frontend dev server:

   ```bash
   npm run dev
   ```

4. Open the printed local URL in your browser.

## API configuration

The Flask API base URL lives in `src/config.js`:

```js
export const API_BASE_URL = 'http://127.0.0.1:5000';
```

When you deploy the backend (e.g. to Render), change this single line to the
deployed URL, for example:

```js
export const API_BASE_URL = 'https://briefready-api.onrender.com';
```

No API keys are stored in the frontend — the Gemini key belongs to the Flask
backend only.

## Expected API contract

`POST {API_BASE_URL}/generate`

Request:

```json
{ "request": "User's project description" }
```

Response:

```json
{
  "success": true,
  "original_request": "...",
  "summary": "...",
  "confirmed": ["..."],
  "to_be_confirmed": ["..."],
  "deliverables": ["..."],
  "questions": ["..."]
}
```

The Flask app must also send CORS headers (`Access-Control-Allow-Origin`, etc.)
so the browser can call it.

## Build for production

```bash
npm run build
```

The optimized static site is emitted to `dist/`.
