import re
from urllib.parse import urlparse

URL_RE = re.compile(r"(?:https?://|www\.)[^\s]+", re.I)

SUSPICIOUS_TLDS = (".xyz", ".top", ".click", ".tk", ".gq", ".ml", ".cf", ".work", ".zip", ".buzz")
SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "rb.gy")
URGENCY_WORDS = ("urgent", "immediately", "verify now", "account suspended", "account blocked",
                 "otp", "kyc", "lottery", "winner", "claim now", "limited time", "refund", "click here")

# brand -> its real domain
BRANDS = {"paypal": "paypal.com", "amazon": "amazon.in", "google": "google.com",
          "sbi": "sbi.co.in", "hdfc": "hdfcbank.com", "icici": "icicibank.com",
          "paytm": "paytm.com", "phonepe": "phonepe.com", "netflix": "netflix.com"}


def _host(url: str) -> str:
    if not url.lower().startswith("http"):
        url = "http://" + url
    return (urlparse(url).hostname or "").lower()


def analyze_text(text: str) -> dict:
    score, flags = 0, []
    low = text.lower()

    hits = [w for w in URGENCY_WORDS if w in low]
    if hits:
        score += min(10 * len(hits), 30)
        flags.append(f"Pressure/urgency language: {', '.join(hits[:4])}")

    for url in URL_RE.findall(text):
        host = _host(url)
        if not host:
            continue
        if host.endswith(SUSPICIOUS_TLDS):
            score += 20; flags.append(f"Suspicious domain ending: {host}")
        if host in SHORTENERS:
            score += 15; flags.append(f"Shortened link hides destination: {host}")
        if re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", host):
            score += 30; flags.append(f"Link uses a raw IP address: {host}")
        if "xn--" in host:
            score += 25; flags.append(f"Possible lookalike (punycode) domain: {host}")
        if host.count("-") >= 3 or host.count(".") >= 4:
            score += 10; flags.append(f"Unusually complex domain: {host}")
        if "@" in url:
            score += 20; flags.append("Link contains '@' (can disguise real destination)")
        for brand, real in BRANDS.items():
            if brand in host and not (host == real or host.endswith("." + real)):
                score += 35; flags.append(f"'{brand}' in domain but not the real {real}: {host}")
                break

    score = min(score, 100)
    verdict = "High Risk" if score >= 60 else "Suspicious" if score >= 25 else "Likely Safe"
    return {"risk_score": score, "verdict": verdict, "flags": flags}