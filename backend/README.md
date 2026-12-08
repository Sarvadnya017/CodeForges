# BriefReady backend

## Local setup (Windows PowerShell)

1. Open PowerShell in this `backend` folder.
2. Create and activate a virtual environment:

   ```powershell
   py -m venv venv
   .\venv\Scripts\Activate.ps1
   ```

3. Install dependencies:

   ```powershell
   pip install -r requirements.txt
   ```

4. Copy `.env.example` to `.env` and add your own Gemini API key.
   Never commit or share `.env`.

5. Start the server:

   ```powershell
   python app.py
   ```

6. Check health in a browser: `http://127.0.0.1:5000/health`

7. Test generation from a second PowerShell window:

   ```powershell
   Invoke-RestMethod -Method Post `
     -Uri http://127.0.0.1:5000/generate `
     -ContentType 'application/json' `
     -Body '{"request":"Build a portfolio website for a photographer"}'
   ```

## API contract

`POST /generate`

Request:
```json
{"request":"Build a portfolio website for a photographer"}
```

Success response:
```json
{
  "success": true,
  "original_request": "...",
  "summary": "...",
  "deliverables": [
    {"title":"...", "description":"...", "status":"confirmed"}
  ],
  "confirmed": [],
  "to_be_confirmed": [],
  "questions": []
}
```

`GET /health` returns `{"status":"ok"}`.

For Render, use:
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app`
- Environment variable: `GEMINI_API_KEY` (set in Render dashboard, not in GitHub)
- Optional environment variable: `GEMINI_MODEL=gemini-2.5-flash`

The frontend should call the deployed backend's `/generate` endpoint and render
the returned arrays. Do not keep static questions or deliverables in the UI.
