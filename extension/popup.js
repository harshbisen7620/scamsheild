// ---------- Helpers ----------
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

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

function saveScanToHistory(preview, data) {
  chrome.storage.local.get({ scanHistory: [] }, (res) => {
    const entry = {
      preview: preview.slice(0, 60),
      verdict: data.verdict || "Done",
      score: data.risk_score ?? "-",
      time: new Date().toLocaleTimeString()
    };
    const updated = [entry, ...res.scanHistory].slice(0, 5);
    chrome.storage.local.set({ scanHistory: updated }, () => renderHistory(updated));
  });
}

function updateBadge(data) {
  const score = Number(data.risk_score);
  if (Number.isNaN(score)) return;

  const color = score >= 60 ? "#d93025"
              : score >= 25 ? "#f9ab00"
              : "#188038";

  chrome.action.setBadgeText({ text: String(Math.round(score)) });
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setTitle({ title: `ScamShield: ${data.verdict} (${score}%)` });
}

function showResult(data) {
  updateBadge(data);

  const score = document.getElementById("scoreDisplay");
  score.innerText = `${data.verdict} (${data.risk_score}%)`;
  score.className = `score ${data.risk_score > 50 ? "high" : "safe"}`;

  const box = document.getElementById("extractedBox");
  if (data.extracted_text) {
    box.innerHTML = `<strong>Text found in screenshot:</strong><br>${esc(data.extracted_text.slice(0, 300))}`;
    box.style.display = "block";
  } else {
    box.style.display = "none";
  }

  document.getElementById("reasonsList").innerHTML =
    (data.reasons || []).map(r => `<li>${esc(r)}</li>`).join("");
  document.getElementById("actionList").innerHTML =
    (data.action_plan || []).map(a => `<li>${esc(a)}</li>`).join("");
  document.getElementById("result").style.display = "block";
}

// ---------- Backend call (text aur/ya image) ----------
async function runAnalysis(text, imageFile, btn, btnLabel) {
  if (btn) { btn.innerText = "Analyzing..."; btn.disabled = true; }

  try {
    const formData = new FormData();
    formData.append("text", text || "");
    if (imageFile) formData.append("image", imageFile);

    const res = await fetch("https://scamsheild-5u3l.onrender.com/analyze", {
      method: "POST",
      body: formData
    });

    if (!res.ok) {
      let msg = `Server Error: ${res.status}`;
      try { msg = (await res.json()).detail || msg; } catch (_) {}
      throw new Error(msg);
    }

    const data = await res.json();
    showResult(data);
    saveScanToHistory(text || (imageFile ? "📷 " + imageFile.name : ""), data);
  } catch (err) {
    console.error("Fetch Error:", err);
    alert(err.message || "Backend connect nahi ho paya! Console (F12) check karein.");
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

// ---------- DOM ready ----------
document.addEventListener("DOMContentLoaded", () => {
  const analyzeBtn = document.getElementById("analyzeBtn");
  const scanTabBtn = document.getElementById("scanTabBtn");
  const imageInput = document.getElementById("imageInput");
  const preview = document.getElementById("preview");

  // History load
  chrome.storage.local.get({ scanHistory: [] }, (res) => renderHistory(res.scanHistory));

  // Right-click scan ka result dikhao
  chrome.storage.local.get({ lastScan: null }, ({ lastScan }) => {
    if (lastScan && Date.now() - lastScan.at < 10 * 60 * 1000) {
      document.getElementById("inputText").value = lastScan.text;
      showResult(lastScan.data);
      chrome.storage.local.remove("lastScan");
    }
  });

  // Screenshot preview
  imageInput.addEventListener("change", () => {
    const file = imageInput.files[0];
    if (!file) { preview.style.display = "none"; return; }

    if (file.size > MAX_IMAGE_BYTES) {
      alert("Image 4 MB se badi hai. Chhoti image chuno.");
      imageInput.value = "";
      preview.style.display = "none";
      return;
    }
    preview.src = URL.createObjectURL(file);
    preview.style.display = "block";
  });

  // Analyze: text, screenshot, ya dono
  analyzeBtn.addEventListener("click", async () => {
    const text = document.getElementById("inputText").value.trim();
    const file = imageInput.files[0];
    if (!text && !file) return alert("Kripya text dalein ya screenshot chunein!");
    await runAnalysis(text, file, analyzeBtn, "Analyze");
  });

  // Current tab scan
  scanTabBtn.addEventListener("click", async () => {
    try {
      const text = await getCurrentTabData();
      await runAnalysis(text, null, scanTabBtn, "🔍 Scan Current Tab");
    } catch (e) {
      alert(e.message);
    }
  });
});
