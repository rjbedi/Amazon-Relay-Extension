// activation-ui.js - Handle activation UI

let timerInterval = null;

document.addEventListener('DOMContentLoaded', async () => {
    // Check if already activated
    const status = await window.LicenseSystem.checkLicenseStatus();
    
    if (status.valid) {
        showMainScreen(status);
    } else {
        showActivationScreen();
    }
    
    // Setup event listeners
    document.getElementById('activateBtn').addEventListener('click', handleActivation);
    document.getElementById('continueBtn').addEventListener('click', openMainExtension);
    document.getElementById('deactivateBtn').addEventListener('click', handleDeactivation);
    document.getElementById('contactLink').addEventListener('click', (e) => {
        e.preventDefault();
        alert('For license keys, please contact:\n\nEmail: support@example.com\nOr visit: https://example.com/license');
    });
    
    // Allow Enter key to activate
    document.getElementById('licenseKey').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleActivation();
        }
    });
});

function showActivationScreen() {
    document.getElementById('activationScreen').style.display = 'block';
    document.getElementById('mainScreen').style.display = 'none';
    clearInterval(timerInterval);
}

function showMainScreen(status) {
    document.getElementById('activationScreen').style.display = 'none';
    document.getElementById('mainScreen').style.display = 'block';
    
    // Display license info
    const typeElement = document.getElementById('licenseType');
    if (status.type === 'demo') {
        typeElement.innerHTML = '<span class="demo-badge">DEMO</span>';
        
        // Show time remaining
        document.getElementById('timeRemainingRow').style.display = 'flex';
        document.getElementById('demoTimer').style.display = 'block';
        
        updateTimer(status.timeRemaining);
        
        // Start countdown timer
        timerInterval = setInterval(async () => {
            const newStatus = await window.LicenseSystem.checkLicenseStatus();
            
            if (!newStatus.valid) {
                clearInterval(timerInterval);
                showExpiredMessage();
            } else {
                updateTimer(newStatus.timeRemaining);
            }
        }, 1000);
        
    } else if (status.type === 'lifetime') {
        typeElement.innerHTML = '<span class="lifetime-badge">LIFETIME</span>';
        document.getElementById('timeRemainingRow').style.display = 'none';
        document.getElementById('demoTimer').style.display = 'none';
    }
}

function updateTimer(milliseconds) {
    const formatted = window.LicenseSystem.formatTimeRemaining(milliseconds);
    document.getElementById('timeRemainingValue').textContent = formatted;
    document.getElementById('demoTimer').textContent = `⏱️ ${formatted}`;
    
    // Warning when less than 1 minute
    if (milliseconds < 60000) {
        document.getElementById('demoTimer').style.color = '#c62828';
    }
}

function showExpiredMessage() {
    alert('⚠️ Demo License Expired!\n\nYour 5-minute demo has ended.\n\nPlease purchase a lifetime license to continue using Amazon Relay Pro.');
    showActivationScreen();
}

async function handleActivation() {
    const keyInput = document.getElementById('licenseKey');
    const key = keyInput.value.trim().toUpperCase();
    const activateBtn = document.getElementById('activateBtn');
    const errorMsg = document.getElementById('errorMessage');
    const successMsg = document.getElementById('successMessage');
    
    // Reset messages
    errorMsg.style.display = 'none';
    successMsg.style.display = 'none';
    
    if (!key) {
        showError('Please enter a license key');
        return;
    }
    
    // Disable button during activation
    activateBtn.disabled = true;
    activateBtn.textContent = 'ACTIVATING...';
    
    try {
        // Validate and activate
        const result = await window.LicenseSystem.activateLicense(key);
        
        if (result.success) {
            successMsg.textContent = `✅ License activated successfully! (${result.type.toUpperCase()})`;
            successMsg.style.display = 'block';
            
            // Wait a moment then show main screen
            setTimeout(async () => {
                const status = await window.LicenseSystem.checkLicenseStatus();
                showMainScreen(status);
            }, 1500);
            
        } else {
            showError(result.error || 'Invalid license key');
            activateBtn.disabled = false;
            activateBtn.textContent = 'ACTIVATE LICENSE';
        }
        
    } catch (error) {
        showError('Activation failed. Please try again.');
        activateBtn.disabled = false;
        activateBtn.textContent = 'ACTIVATE LICENSE';
    }
}

async function handleDeactivation() {
    const confirmed = confirm('⚠️ Are you sure you want to deactivate your license?\n\nYou will need to re-enter your license key to use the extension again.');
    
    if (confirmed) {
        await window.LicenseSystem.deactivateLicense();
        
        // Stop extension if running
        chrome.storage.local.set({ isRunning: false });
        
        alert('✅ License deactivated successfully.');
        showActivationScreen();
    }
}

function openMainExtension() {
    // Open the main popup
    window.location.href = 'popup.html';
}

function showError(message) {
    const errorMsg = document.getElementById('errorMessage');
    errorMsg.textContent = '❌ ' + message;
    errorMsg.style.display = 'block';
}

// Generate demo key for testing (developer only)
window.generateTestKeys = () => {
    console.log('=== TEST LICENSE KEYS ===');
    console.log('Demo Key:', window.LicenseSystem.generateDemoKey());
    console.log('Lifetime Key:', window.LicenseSystem.generateLifetimeKey());
    console.log('\nCopy one of these keys and paste in the activation screen to test.');
};