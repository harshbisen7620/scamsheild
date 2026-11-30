// ---------- Helpers ----------
function esc(s) {
  const d = document.createElement("div");
  d.textContent = String(s ?? "");
  return d.innerHTML;
}

function renderHistory(items) {
  const list = document.getElementById("historyList");
  if (!list) return;
  list.innerHTML = items
    .map(i => `<li><strong>${esc(i.verdict)}</strong> (${esc(i.score)}%): ${esc(i.preview)}</li>`)
    .join("");
}

function saveScanToHistory(inputText, data) {
  chrome.storage.local.get({ scanHistory: [] }, (res) => {
    const entry = {
      preview: inputText.slice(0, 60),
      verdict: data.verdict || "Done",
      score: data.risk_score ?? "-",
      time: new Date().toLocaleTimeString()
    };
    const updated = [entry, ...res.scanHistory].slice(0, 5);
    chrome.storage.local.set({ scanHistory: updated }, () => renderHistory(updated));
  });
}

function showResult(data) {
  const score = document.getElementById("scoreDisplay");
  score.innerText = `${data.verdict} (${data.risk_score}%)`;
  score.className = `score ${data.risk_score > 50 ? "high" : "safe"}`;

  document.getElementById("reasonsList").innerHTML =
    (data.reasons || []).map(r => `<li>${esc(r)}</li>`).join("");
  document.getElementById("actionList").innerHTML =
    (data.action_plan || []).map(a => `<li>${esc(a)}</li>`).join("");
  document.getElementById("result").style.display = "block";
}

// ---------- Core: backend call ----------
async function runAnalysis(text, btn, btnLabel) {
  if (btn) { btn.innerText = "Analyzing..."; btn.disabled = true; }

  try {
    const formData = new FormData();
    formData.append("text", text);

    const res = await fetch("https://scamsheild-5u3l.onrender.com/analyze", {
      method: "POST",
      body: formData
    });
    if (!res.ok) throw new Error(`Server Error: ${res.status}`);

    const data = await res.json();
    showResult(data);
    saveScanToHistory(text, data);
  } catch (err) {
    console.error("Fetch Error:", err);
    alert("Backend connect nahi ho paya! Console (F12) check karein.");
  } finally {
    if (btn) { btn.innerText = btnLabel; btn.disabled = false; }
  }
}

// ---------- Current tab ka text ----------
async function getCurrentTabData() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab || !/^https?:/.test(tab.url)) {
    throw new Error("Is page ko scan nahi kiya ja sakta (chrome:// ya khaali tab).");
  }

  const [res] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => document.body.innerText.slice(0, 3000)
  });

  return `URL: ${tab.url}\n\n${res.result || ""}`;
}

// ---------- Sab kuch DOM ready hone ke baad ----------
document.addEventListener("DOMContentLoaded", () => {
  const analyzeBtn = document.getElementById("analyzeBtn");
  const scanTabBtn = document.getElementById("scanTabBtn");

  // History load
  chrome.storage.local.get({ scanHistory: [] }, (res) => renderHistory(res.scanHistory));

  // Manual text analyze
  analyzeBtn.addEventListener("click", async () => {
    const text = document.getElementById("inputText").value;
    if (!text) return alert("Kripya pehle text dalein!");
    await runAnalysis(text, analyzeBtn, "Analyze");
  });

  // Current tab scan
  if (scanTabBtn) {
    scanTabBtn.addEventListener("click", async () => {
      try {
        const text = await getCurrentTabData();
        await runAnalysis(text, scanTabBtn, "🔍 Scan Current Tab");
      } catch (e) {
        alert(e.message);
      }
    });
  }
});