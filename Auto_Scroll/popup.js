const startBtn = document.getElementById('start');
const stopBtn = document.getElementById('stop');
const speedInput = document.getElementById('speed');
const speedValue = document.getElementById('speedValue');
const statusEl = document.getElementById('status');
const noteEl = document.getElementById('note');

let currentSpeed = 50;

// Load saved speed
chrome.storage.sync.get({ speed: 50 }, (data) => {
  currentSpeed = data.speed;
  speedInput.value = currentSpeed;
  speedValue.textContent = currentSpeed;
});

// Save speed on change
speedInput.addEventListener('input', () => {
  currentSpeed = parseInt(speedInput.value, 10);
  speedValue.textContent = currentSpeed;
  chrome.storage.sync.set({ speed: currentSpeed });
});

function setStatus(running) {
  if (running) {
    statusEl.textContent = 'Running';
    statusEl.className = 'status status--running';
    startBtn.disabled = true;
    stopBtn.disabled = false;
  } else {
    statusEl.textContent = 'Stopped';
    statusEl.className = 'status status--stopped';
    startBtn.disabled = false;
    stopBtn.disabled = true;
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendMessageToTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (e) {
    return null;
  }
}

async function ensureContentScript(tabId) {
  const ping = await sendMessageToTab(tabId, { action: 'ping' });
  if (ping && ping.running !== undefined) {
    return true;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js']
    });
    return true;
  } catch (e) {
    console.error('Injection failed:', e);
    return false;
  }
}

startBtn.addEventListener('click', async () => {
  noteEl.textContent = '';
  const tab = await getActiveTab();
  if (!tab || !tab.id) {
    noteEl.textContent = 'No active tab.';
    return;
  }

  const url = tab.url || '';
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    noteEl.textContent = 'This page does not allow extensions.';
    return;
  }

  const injected = await ensureContentScript(tab.id);
  if (!injected) {
    noteEl.textContent = 'Could not inject into this page.';
    return;
  }

  const response = await sendMessageToTab(tab.id, {
    action: 'start',
    speed: currentSpeed
  });

  if (response && response.status === 'started') {
    setStatus(true);
  } else {
    noteEl.textContent = 'Failed to start.';
  }
});

stopBtn.addEventListener('click', async () => {
  noteEl.textContent = '';
  const tab = await getActiveTab();
  if (!tab || !tab.id) return;

  await sendMessageToTab(tab.id, { action: 'stop' });
  setStatus(false);
});

// Check running state when popup opens
(async () => {
  const tab = await getActiveTab();
  if (tab && tab.id) {
    const ping = await sendMessageToTab(tab.id, { action: 'ping' });
    if (ping && ping.running) {
      setStatus(true);
    } else {
      setStatus(false);
    }
  } else {
    setStatus(false);
  }
})();