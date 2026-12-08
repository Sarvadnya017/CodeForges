# Project memory

## Product intent & audience

- BriefReady: AI-powered project requirement clarification tool. Users paste client briefs; a Flask backend (existing, separate) analyzes them and returns structured requirements.
- Frontend-only SPA (Vite + React); no backend or database is created in this project.
- Built for a polished college project demonstration; deploy target is Render for the backend later.

## Brand personality & voice

- Premium SaaS feel: professional, confident, modern — deliberately not "student project" quality.
- Friendly, helpful tone in validation and error messages (e.g., "backend not reachable" style feedback).

## Visual design & UX direction

- Navy blue / white / subtle blue palette; modern typography, generous spacing, rounded cards.
- Smooth animations and hover effects; responsive across desktop, tablet, mobile.
- Sticky nav bar with BriefReady branding (Lucide icons for logos/icons only).
- Single-page flow: hero (with "how it works" strip and FAQ) → analyzer → results dashboard below, same page.
- Analyzer: large textarea with guided placeholder, character counter, Analyze button, empty-input validation, spinner during analysis, "New brief" reset.
- Results dashboard: six color-coded sections with icons and individual copy buttons (Original Request, Project Summary, Confirmed Requirements, Needs Clarification, Deliverables Checklist, Clarification Questions) plus a "Copy full report" action.
- Unclear points visually distinct from confirmed requirements — assumptions never shown as confirmed.
- Results render only after a successful analysis.

## Decisions, constraints & rationale

- API integration: POST to `/generate` on Flask backend; base URL isolated in `src/config.js` for easy swap to the Render URL later. Request body: `{ request }`. Response fields: `success`, `original_request`, `summary`, `confirmed`, `to_be_confirmed`, `deliverables`, `questions`.
- Real API data only — no mock data or hardcoded responses; frontend handles connection errors, server errors, and unsuccessful responses.
- No Gemini API key or secrets in frontend code.
- Backend must enable CORS for the browser to call it (documented in README).
- TypeScript project consuming a plain-JS `src/config.js` — a type declaration was added for compatibility.
- Build verified passing; a fix was applied for non-standard Tailwind icon size classes.
- README includes local run instructions.
- GitHub: user has an existing private repo "BriefReady"; repository linking/pushing must happen via Bolt's GitHub integration (not doable from chat). Don't create repos or change visibility.

## Open questions & assumptions

- Assumed: backend CORS config is in the user's control; exact allowed origins TBD (local dev vs. deployed frontend origin).
- Assumed: response arrays are string lists; shape confirmed only against user's stated contract, not a live backend test.
- Unverified: whether the deployed frontend and Flask backend will be same-origin or cross-origin (affects CORS/proxy setup on Render).
- Open: user hasn't yet confirmed the GitHub push to the private BriefReady repo has happened.