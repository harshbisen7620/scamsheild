import base64
import json
import os
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from openai import OpenAI
from risk import analyze_text

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY", ""))

SYSTEM_PROMPT = """
You are ScamShield. Analyze the given message (text and/or screenshot) for scams.
If a screenshot is given, first read all visible text from it, including any links.
Return ONLY JSON in this format:
{
  "risk_score": 95,
  "verdict": "HIGH RISK - SCAM",
  "reasons": ["Reason 1", "Reason 2"],
  "action_plan": ["Action 1", "Action 2"],
  "extracted_text": "text you read from the screenshot, or empty string"
}
"""

DEFAULT_ACTIONS = [
    "Do not click any links or share OTP, PIN or passwords.",
    "Verify directly with the official website or app of the company.",
    "Report suspicious messages at cybercrime.gov.in or call 1930 (India).",
]

ALLOWED_TYPES = {"image/png", "image/jpeg", "image/webp"}
MAX_IMAGE_BYTES = 4 * 1024 * 1024  # 4 MB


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
async def analyze_scam(
    text: str = Form(""),
    image: Optional[UploadFile] = File(None),
):
    text = (text or "").strip()

    # Screenshot padho (agar aaya ho)
    image_b64, mime = None, None
    if image is not None and image.filename:
        mime = image.content_type
        if mime not in ALLOWED_TYPES:
            raise HTTPException(400, "Only PNG, JPG or WEBP images are allowed.")
        data = await image.read()
        if len(data) > MAX_IMAGE_BYTES:
            raise HTTPException(400, "Image is too large (max 4 MB).")
        image_b64 = base64.b64encode(data).decode()

    if not text and not image_b64:
        raise HTTPException(400, "Send some text or a screenshot.")

    # AI ko bhejne wala content
    prompt = f"Analyze this message: {text}" if text else \
        "Analyze the scam risk of the message in this screenshot."
    content = [{"type": "text", "text": prompt}]
    if image_b64:
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:{mime};base64,{image_b64}"},
        })

    ai = {}
    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": content},
            ],
            response_format={"type": "json_object"},
        )
        ai = json.loads(response.choices[0].message.content)
    except Exception as e:
        print("ERROR:", e)

    # Rule-based check: typed text + screenshot se nikla text, dono par
    extracted = str(ai.get("extracted_text") or "")
    rule = analyze_text(f"{text}\n{extracted}")

    try:
        ai_score = int(ai.get("risk_score", 0))
    except (TypeError, ValueError):
        ai_score = 0
    score = max(ai_score, rule["risk_score"])

    reasons = list(rule["flags"]) + list(ai.get("reasons", []))
    if not reasons:
        reasons = ["No clear scam signs found."]

    return {
        "risk_score": score,
        "verdict": verdict_from_score(score),
        "reasons": reasons,
        "action_plan": ai.get("action_plan") or DEFAULT_ACTIONS,
        "extracted_text": extracted,
    }