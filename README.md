# 🛡️ ScamShield

ScamShield is a Chrome extension with a FastAPI backend that helps users spot scam messages, phishing links and fake screenshots. It combines **AI analysis (OpenAI)** with **rule-based domain checks** to give a risk score, the reasons behind it, and a clear action plan.

**Live API docs:** https://scamsheild-5u3l.onrender.com/docs

> The backend runs on Render's free tier and sleeps after inactivity. The first request can take 30-60 seconds.

---

## Features

- **Text scan:** paste any SMS, email or chat message and get a verdict.
- **Current tab scan:** one click scans the URL and visible text of the open page.
- **Screenshot scan:** upload a PNG/JPG/WEBP of an SMS or chat. The AI reads the text and links in it.
- **Right-click scan:** select text or right-click a link and choose *Scan with ScamShield*.
- **Risk score (0-100) and verdict:** Likely Safe / Suspicious / High Risk.
- **Rule-based red flags:** suspicious domain endings, shortened links, raw IP links, lookalike (punycode) domains, brand names in fake domains, and pressure words such as "urgent", "OTP", "KYC".
- **Action plan:** practical next steps, including reporting at cybercrime.gov.in or calling 1930 (India).
- **Icon badge:** the extension icon shows the last score in red, yellow or green.
- **Recent scans:** the last 5 scans are stored locally in the browser.

## How it works

```
Chrome Extension (popup.js / background.js)
        |  POST /analyze  (multipart/form-data: text and/or image)
        v
FastAPI backend (app.py) on Render
   |-- risk.py      -> rule-based checks on text and links
   |-- OpenAI API   -> AI analysis (gpt-4o-mini, with vision for screenshots)
        |
        v
Merged result: risk_score, verdict, reasons, action_plan, extracted_text
```

The final score is the higher of the AI score and the rule-based score, so an obvious phishing link is caught even if the AI call fails.

## Tech stack

| Part | Technology |
|---|---|
| Extension | Chrome Manifest V3, JavaScript, HTML/CSS |
| Backend | Python, FastAPI, Uvicorn |
| AI | OpenAI API (gpt-4o-mini) |
| Hosting | Render (backend), GitHub (code) |

## Project structure

```
scamfeild/
├── app.py              # FastAPI backend (/analyze endpoint)
├── risk.py             # Rule-based risk checks
├── requirements.txt    # Python dependencies
└── extension/
    ├── manifest.json   # Extension config and permissions
    ├── popup.html      # Popup UI
    ├── popup.js        # Popup logic (scan, history, badge)
    └── background.js   # Right-click menu scan
```

## API

### `POST /analyze`

Form fields (send at least one):

| Field | Type | Description |
|---|---|---|
| `text` | string | Message or URL to check |
| `image` | file | PNG, JPG or WEBP screenshot, max 4 MB |

Example response:

```json
{
  "risk_score": 95,
  "verdict": "High Risk",
  "reasons": ["Suspicious domain ending: sbi-kyc-update.xyz", "Pressure/urgency language: urgent, kyc"],
  "action_plan": ["Do not click any links or share OTP, PIN or passwords."],
  "extracted_text": ""
}
```

## Setup

### 1. Backend (local)

```bash
git clone https://github.com/harshbisen7620/scamsheild.git
cd scamsheild
pip install -r requirements.txt
export OPENAI_API_KEY="your-key-here"
uvicorn app:app --reload
```

Open http://127.0.0.1:8000/docs to test the API.

### 2. Chrome extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.
3. Pin ScamShield to the toolbar.

To use your own backend, change the URL in `extension/popup.js` and `extension/background.js`, and update `host_permissions` in `manifest.json`.

### 3. Deploy on Render

- **Build command:** `pip install -r requirements.txt`
- **Start command:** `uvicorn app:app --host 0.0.0.0 --port $PORT`
- **Environment variable:** `OPENAI_API_KEY`

## Privacy

- Text and screenshots you scan are sent to the ScamShield backend and then to OpenAI for analysis.
- ScamShield does not store scanned content on the server.
- Scan history is saved only in your browser (`chrome.storage.local`).
- Do not scan messages containing real OTPs, passwords or bank details.

## Limitations

- Results are guidance, not a guarantee. Always verify with the official website or app.
- Normal pages may sometimes trigger false alarms because of words like "refund" or "click here".
- Badge and history reflect the last scans in one browser, not per tab.
- The free hosting tier has cold starts.

## Future scope

- Hindi / Hinglish explanations
- Per-tab risk badges and automatic link warnings
- Checking links against known phishing databases
- Rate limiting and an API token for the backend
- Support for more browsers

## Author

Harsh Bisen
