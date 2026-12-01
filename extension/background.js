const API = "https://scamsheild-5u3l.onrender.com/analyze";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "scan-with-scamshield",
    title: "Scan with ScamShield",
    contexts: ["selection", "link"]
  });
});

function setBadge(text, color) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== "scan-with-scamshield") return;

  // Selected text ho toh woh, nahi toh link ka URL
  const text = (info.selectionText || info.linkUrl || "").slice(0, 3000);
  if (!text) return;

  setBadge("...", "#6b7280");

  try {
    const formData = new FormData();
    formData.append("text", text);

    const res = await fetch(API, { method: "POST", body: formData });
    if (!res.ok) throw new Error(`Server Error: ${res.status}`);
    const data = await res.json();

    const score = Number(data.risk_score) || 0;
    setBadge(
      String(Math.round(score)),
      score >= 60 ? "#d93025" : score >= 25 ? "#f9ab00" : "#188038"
    );
    chrome.action.setTitle({ title: `ScamShield: ${data.verdict} (${score}%)` });

    // History mein save karo
    const { scanHistory = [] } = await chrome.storage.local.get("scanHistory");
    const entry = {
      preview: text.slice(0, 60),
      verdict: data.verdict || "Done",
      score,
      time: new Date().toLocaleTimeString()
    };
    await chrome.storage.local.set({
      scanHistory: [entry, ...scanHistory].slice(0, 5),
      lastScan: { text: text.slice(0, 500), data, at: Date.now() }
    });

    // Popup kholne ki koshish (kuch Chrome versions mein fail ho sakta hai)
    try { await chrome.action.openPopup(); } catch (_) {}
  } catch (err) {
    console.error("Context scan error:", err);
    setBadge("ERR", "#6b7280");
  }
});