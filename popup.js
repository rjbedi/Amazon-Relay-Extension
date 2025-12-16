// popup.js - Amazon Relay Pro - Complete Fixed Version

document.addEventListener('DOMContentLoaded', async () => {
  
  // ============ CHECK LICENSE FIRST ============
  const licenseStatus = await checkLicense();
  
  if (!licenseStatus.valid) {
    // Hide main screen, show license screen
    document.getElementById('mainScreen').style.display = 'none';
    document.getElementById('licenseScreen').style.display = 'block';
    return;
  }
  
  // License is valid - show main screen, hide license screen
  document.getElementById('licenseScreen').style.display = 'none';
  document.getElementById('mainScreen').style.display = 'block';
  
  // Update license status display
  updateLicenseDisplay(licenseStatus);
  
  // ============ MAIN EXTENSION CODE ============
  const startBtn = document.getElementById('startBtn');
  const excludeInput = document.getElementById('excludeInput');
  const excludeTags = document.getElementById('excludeTags');
  const autoBookToggle = document.getElementById('autoBook');
  const bookLimitInput = document.getElementById('bookLimit');
  const bookedCountSpan = document.getElementById('bookedCount');
  const bookedLimitDisplay = document.getElementById('bookedLimitDisplay');
  
  let excludeList = [];
  let isRunning = false;

  // Load saved settings
  chrome.storage.local.get(['settings', 'excludeList', 'isRunning', 'bookedCount'], (result) => {
    if (result.settings) {
      document.getElementById('refreshMs').value = result.settings.refreshMs || 500;
      document.getElementById('randomizerMs').value = result.settings.randomizerMs || 200;
      document.getElementById('minPayout').value = result.settings.minPayout || 500;
      document.getElementById('minRate').value = result.settings.minRate || 2.4;
      document.getElementById('maxStops').value = result.settings.maxStops || 4;
      document.getElementById('rangeMin').value = result.settings.rangeMin || 30;
      document.getElementById('rangeMax').value = result.settings.rangeMax || 120;
      document.getElementById('autoBook').checked = result.settings.autoBook || false;
      document.getElementById('bookLimit').value = result.settings.bookLimit || 4;
      bookedLimitDisplay.textContent = result.settings.bookLimit || 4;
    }
    
    if (result.excludeList) {
      excludeList = result.excludeList;
      renderTags();
    }
    
    if (result.isRunning) {
      isRunning = true;
      startBtn.textContent = 'STOP';
      startBtn.style.background = 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)';
    }
    
    if (result.bookedCount !== undefined) {
      bookedCountSpan.textContent = result.bookedCount;
    }
  });

  // Exclude input handler
  excludeInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const value = excludeInput.value.trim().toUpperCase();
      if (value && !excludeList.includes(value)) {
        excludeList.push(value);
        chrome.storage.local.set({ excludeList });
        renderTags();
        excludeInput.value = '';
      }
    }
  });

  function renderTags() {
    excludeTags.innerHTML = '';
    excludeList.forEach((tag, index) => {
      const tagEl = document.createElement('div');
      tagEl.className = 'tag';
      tagEl.innerHTML = `
        ${tag}
        <span class="tag-remove" data-index="${index}">×</span>
      `;
      excludeTags.appendChild(tagEl);
    });

    document.querySelectorAll('.tag-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        excludeList.splice(index, 1);
        chrome.storage.local.set({ excludeList });
        renderTags();
      });
    });
  }

  // Update book limit display
  bookLimitInput.addEventListener('input', (e) => {
    bookedLimitDisplay.textContent = e.target.value;
  });

  // Start/Stop button
  startBtn.addEventListener('click', async () => {
    if (!isRunning) {
      // Verify license again before starting
      const status = await checkLicense();
      if (!status.valid) {
        alert('⚠️ License expired or invalid. Please reactivate.');
        document.getElementById('mainScreen').style.display = 'none';
        document.getElementById('licenseScreen').style.display = 'block';
        return;
      }
      
      const settings = {
        refreshMs: parseInt(document.getElementById('refreshMs').value),
        randomizerMs: parseInt(document.getElementById('randomizerMs').value),
        minPayout: parseFloat(document.getElementById('minPayout').value),
        minRate: parseFloat(document.getElementById('minRate').value),
        maxStops: parseInt(document.getElementById('maxStops').value),
        rangeMin: parseInt(document.getElementById('rangeMin').value),
        rangeMax: parseInt(document.getElementById('rangeMax').value),
        autoBook: document.getElementById('autoBook').checked,
        bookLimit: parseInt(document.getElementById('bookLimit').value),
        excludeList: excludeList
      };

      chrome.storage.local.set({ settings, isRunning: true, bookedCount: 0 });

      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, { action: "start", settings });
        }
      });

      isRunning = true;
      startBtn.textContent = 'STOP';
      startBtn.style.background = 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)';
      bookedCountSpan.textContent = '0';

    } else {
      chrome.storage.local.set({ isRunning: false });

      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, { action: "stop" });
        }
      });

      isRunning = false;
      startBtn.textContent = 'START';
      startBtn.style.background = 'linear-gradient(135deg, #FF9900 0%, #FF6600 100%)';
    }
  });

  // Deactivate button
  document.getElementById('deactivateBtn').addEventListener('click', async () => {
    const confirmed = confirm('⚠️ Are you sure you want to deactivate your license?');
    if (confirmed) {
      await chrome.storage.local.remove(['relay_license', 'relay_activation_time', 'isRunning']);
      
      // Stop extension if running
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, { action: "stop" });
        }
      });
      
      alert('✅ License deactivated successfully.');
      
      // Show license screen
      document.getElementById('mainScreen').style.display = 'none';
      document.getElementById('licenseScreen').style.display = 'block';
    }
  });
  
  // Activate button in license screen
  document.getElementById('activateBtn').addEventListener('click', async () => {
    const keyInput = document.getElementById('licenseKeyInput');
    const key = keyInput.value.trim().toUpperCase();
    const errorDiv = document.getElementById('licenseError');
    
    errorDiv.style.display = 'none';
    
    if (!key) {
      errorDiv.textContent = 'Please enter a license key';
      errorDiv.style.display = 'block';
      return;
    }
    
    // Validate key
    const validDemoKeys = [
      'DEMO-1N2K3L4M5N-8H9J',
      'DEMO-1O3P5Q7R9S-2K4M',
      'DEMO-2A4B6C8D0E-5L7N'
    ];
    
    const validLifetimeKeys = [
      'LIFE-P6Q7R8S9T0-1S3T',
      'LIFE-U1V2W3X4Y5-5U7V',
      'LIFE-Z6A7B8C9D0-9W1X',
      'LIFE-E1F2G3H4I5-3Y5Z',
      'LIFE-J6K7L8M9N0-7A9B',
      'LIFE-Y1Z2A3B4C5-9G1H',
      'LIFE-D6E7F8G9H0-3I5J'
    ];
    
    let licenseType = null;
    if (validLifetimeKeys.includes(key)) {
      licenseType = 'lifetime';
    } else if (validDemoKeys.includes(key)) {
      licenseType = 'demo';
    } else {
      errorDiv.textContent = 'Invalid license key. Please check and try again.';
      errorDiv.style.display = 'block';
      return;
    }
    
    // Save license
    const activationTime = Date.now();
    await chrome.storage.local.set({
      relay_license: key,
      relay_activation_time: activationTime
    });
    
    // Show main screen
    const status = await checkLicense();
    document.getElementById('licenseScreen').style.display = 'none';
    document.getElementById('mainScreen').style.display = 'block';
    updateLicenseDisplay(status);
    
    alert(`✅ License activated successfully! (${licenseType.toUpperCase()})`);
  });
});

// ============ LICENSE CHECK FUNCTION ============
async function checkLicense() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['relay_license', 'relay_activation_time'], (result) => {
      const license = result.relay_license;
      const activationTime = result.relay_activation_time;
      
      if (!license) {
        resolve({ valid: false, reason: 'no_license' });
        return;
      }
      
      const validDemoKeys = [
        'DEMO-1N2K3L4M5N-8H9J',
        'DEMO-1O3P5Q7R9S-2K4M',
        'DEMO-2A4B6C8D0E-5L7N'
      ];
      
      const validLifetimeKeys = [
        'LIFE-P6Q7R8S9T0-1S3T',
        'LIFE-U1V2W3X4Y5-5U7V',
        'LIFE-Z6A7B8C9D0-9W1X',
        'LIFE-E1F2G3H4I5-3Y5Z',
        'LIFE-J6K7L8M9N0-7A9B',
        'LIFE-Y1Z2A3B4C5-9G1H',
        'LIFE-D6E7F8G9H0-3I5J'
      ];
      
      if (validLifetimeKeys.includes(license)) {
        resolve({ valid: true, type: 'lifetime' });
        return;
      }
      
      if (validDemoKeys.includes(license)) {
        if (!activationTime) {
          resolve({ valid: false, reason: 'invalid_demo' });
          return;
        }
        
        const currentTime = Date.now();
        const elapsedTime = currentTime - activationTime;
        const timeRemaining = (5 * 60 * 1000) - elapsedTime;
        
        if (timeRemaining <= 0) {
          resolve({ valid: false, reason: 'demo_expired', type: 'demo' });
          return;
        }
        
        resolve({ 
          valid: true, 
          type: 'demo',
          timeRemaining: timeRemaining
        });
        return;
      }
      
      resolve({ valid: false, reason: 'invalid_format' });
    });
  });
}

// ============ UPDATE LICENSE DISPLAY ============
function updateLicenseDisplay(status) {
  const licenseBar = document.querySelector('#mainScreen > div[style*="background: linear-gradient"]');
  
  if (!licenseBar) return;
  
  const statusText = licenseBar.querySelector('span');
  
  if (status.type === 'demo') {
    statusText.textContent = `⏱️ DEMO (${formatTime(status.timeRemaining)} remaining)`;
    licenseBar.style.background = 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)';
    
    // Update timer every second
    const timerInterval = setInterval(async () => {
      const newStatus = await checkLicense();
      if (!newStatus.valid) {
        clearInterval(timerInterval);
        alert('⚠️ Demo license expired!');
        document.getElementById('mainScreen').style.display = 'none';
        document.getElementById('licenseScreen').style.display = 'block';
      } else {
        statusText.textContent = `⏱️ DEMO (${formatTime(newStatus.timeRemaining)} remaining)`;
      }
    }, 1000);
    
  } else if (status.type === 'lifetime') {
    statusText.textContent = '♾️ LIFETIME LICENSE';
    licenseBar.style.background = 'linear-gradient(135deg, #00C864 0%, #007E40 100%)';
  }
}

function formatTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}