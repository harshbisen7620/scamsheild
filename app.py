import json
import os
from fastapi import FastAPI, Form
from fastapi.middleware.cors import CORSMiddleware
from openai import OpenAI
from risk import analyze_text

app = FastAPI()

# Chrome extension ke liye CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

api_key = os.environ.get("OPENAI_API_KEY", "")
client = OpenAI(api_key=api_key)

SYSTEM_PROMPT = """
You are ScamShield. Analyze text for scams.
Return ONLY JSON format:
{
  "risk_score": 95,
  "verdict": "HIGH RISK - SCAM",
  "reasons": ["Reason 1", "Reason 2"],
  "action_plan": ["Action 1", "Action 2"]
}
"""

DEFAULT_ACTIONS = [
    "Do not click any links or share OTP, PIN or passwords.",
    "Verify directly with the official website or app of the company.",
    "Report suspicious messages at cybercrime.gov.in or call 1930 (India).",
]


def verdict_from_score(score: int) -> str:
    if score >= 60:
        return "High Risk"
    if score >= 25:
        return "Suspicious"
    return "Likely Safe"


@app.get("/")
def root():
    return {"status": "ScamShield API is running. Use POST /analyze or visit /docs"}


@app.post("/analyze")
async def analyze_scam(text: str = Form(...)):
    # 1. Rule-based check (hamesha chalega, OpenAI fail ho tab bhi)
    rule = analyze_text(text)

    # 2. AI check
    ai = {}
    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"Analyze this message: {text}"},
            ],
            response_format={"type": "json_object"},
        )
        ai = json.loads(response.choices[0].message.content)
    except Exception as e:
        print("ERROR:", e)

    # 3. Dono ko merge karo
    try:
        ai_score = int(ai.get("risk_score", 0))
    except (TypeError, ValueError):
        ai_score = 0

    score = max(ai_score, rule["risk_score"])

    reasons = list(rule["flags"]) + list(ai.get("reasons", []))
    if not reasons:
        reasons = ["No clear scam signs found."]

    action_plan = ai.get("action_plan") or DEFAULT_ACTIONS

    return {
        "risk_score": score,
        "verdict": verdict_from_score(score),
        "reasons": reasons,
        "action_plan": action_plan,
    }