// activation.js - Hardcoded License Key System

const LICENSE_CONFIG = {
    DEMO_PREFIX: 'DEMO-',
    LIFETIME_PREFIX: 'LIFE-',
    DEMO_DURATION: 5 * 60 * 1000, // 5 minutes in milliseconds
    STORAGE_KEY: 'relay_license',
    ACTIVATION_TIME_KEY: 'relay_activation_time'
};

// HARDCODED VALID KEYS - Only these keys will work
const VALID_KEYS = {
    DEMO: [
        'DEMO-1N2K3L4M5N-8H9J',
        'DEMO-1O3P5Q7R9S-2K4M',
        'DEMO-2A4B6C8D0E-5L7N'
    ],
    LIFETIME: [
        'LIFE-P6Q7R8S9T0-1S3T',
        'LIFE-U1V2W3X4Y5-5U7V',
        'LIFE-Z6A7B8C9D0-9W1X',
        'LIFE-E1F2G3H4I5-3Y5Z',
        'LIFE-J6K7L8M9N0-7A9B',
        'LIFE-Y1Z2A3B4C5-9G1H',
        'LIFE-D6E7F8G9H0-3I5J'
    ]
};

// Validate license key against hardcoded list
function validateKeyFormat(key) {
    if (!key || typeof key !== 'string') return false;
    
    // Convert to uppercase for comparison
    const upperKey = key.toUpperCase().trim();
    
    // Check if it's in the demo list
    if (VALID_KEYS.DEMO.includes(upperKey)) {
        return true;
    }
    
    // Check if it's in the lifetime list
    if (VALID_KEYS.LIFETIME.includes(upperKey)) {
        return true;
    }
    
    // Key not found in valid lists
    return false;
}

// Get license type
function getLicenseType(key) {
    const upperKey = key.toUpperCase().trim();
    
    if (VALID_KEYS.DEMO.includes(upperKey)) {
        return 'demo';
    }
    
    if (VALID_KEYS.LIFETIME.includes(upperKey)) {
        return 'lifetime';
    }
    
    return null;
}

// Check if license is still valid
async function checkLicenseStatus() {
    return new Promise((resolve) => {
        chrome.storage.local.get([LICENSE_CONFIG.STORAGE_KEY, LICENSE_CONFIG.ACTIVATION_TIME_KEY], (result) => {
            const license = result[LICENSE_CONFIG.STORAGE_KEY];
            const activationTime = result[LICENSE_CONFIG.ACTIVATION_TIME_KEY];
            
            if (!license) {
                resolve({ valid: false, reason: 'no_license' });
                return;
            }
            
            if (!validateKeyFormat(license)) {
                resolve({ valid: false, reason: 'invalid_key' });
                return;
            }
            
            const licenseType = getLicenseType(license);
            
            if (licenseType === 'lifetime') {
                resolve({ 
                    valid: true, 
                    type: 'lifetime',
                    timeRemaining: null 
                });
                return;
            }
            
            if (licenseType === 'demo') {
                if (!activationTime) {
                    resolve({ valid: false, reason: 'no_activation_time' });
                    return;
                }
                
                const currentTime = Date.now();
                const elapsedTime = currentTime - activationTime;
                const timeRemaining = LICENSE_CONFIG.DEMO_DURATION - elapsedTime;
                
                if (timeRemaining <= 0) {
                    resolve({ 
                        valid: false, 
                        reason: 'demo_expired',
                        type: 'demo'
                    });
                    return;
                }
                
                resolve({ 
                    valid: true, 
                    type: 'demo',
                    timeRemaining: timeRemaining,
                    expiresAt: activationTime + LICENSE_CONFIG.DEMO_DURATION
                });
                return;
            }
            
            resolve({ valid: false, reason: 'unknown_type' });
        });
    });
}

// Activate license
async function activateLicense(key) {
    return new Promise((resolve) => {
        if (!validateKeyFormat(key)) {
            resolve({ success: false, error: 'Invalid license key. Please check your key and try again.' });
            return;
        }
        
        const licenseType = getLicenseType(key);
        const activationTime = Date.now();
        
        // Store the key in uppercase
        const upperKey = key.toUpperCase().trim();
        
        chrome.storage.local.set({
            [LICENSE_CONFIG.STORAGE_KEY]: upperKey,
            [LICENSE_CONFIG.ACTIVATION_TIME_KEY]: activationTime
        }, () => {
            resolve({ 
                success: true, 
                type: licenseType,
                activationTime: activationTime
            });
        });
    });
}

// Deactivate license (for demo expiry or manual removal)
async function deactivateLicense() {
    return new Promise((resolve) => {
        chrome.storage.local.remove([LICENSE_CONFIG.STORAGE_KEY, LICENSE_CONFIG.ACTIVATION_TIME_KEY], () => {
            resolve({ success: true });
        });
    });
}

// Format time remaining for display
function formatTimeRemaining(milliseconds) {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}m ${seconds}s`;
}

// Check if a key is valid (for testing purposes)
function isValidKey(key) {
    return validateKeyFormat(key);
}

// Get all valid demo keys (for admin/testing purposes)
function getValidDemoKeys() {
    return [...VALID_KEYS.DEMO];
}

// Get all valid lifetime keys (for admin/testing purposes)
function getValidLifetimeKeys() {
    return [...VALID_KEYS.LIFETIME];
}

// Make available globally for Chrome extension
window.LicenseSystem = {
    validateKeyFormat,
    getLicenseType,
    checkLicenseStatus,
    activateLicense,
    deactivateLicense,
    formatTimeRemaining,
    isValidKey,
    getValidDemoKeys,
    getValidLifetimeKeys
};

// Debug function to show valid keys (REMOVE IN PRODUCTION)
window.showValidKeys = () => {
    console.log('=== VALID DEMO KEYS (5 minutes) ===');
    VALID_KEYS.DEMO.forEach((key, i) => {
        console.log(`${i + 1}. ${key}`);
    });
    
    console.log('\n=== VALID LIFETIME KEYS (Permanent) ===');
    VALID_KEYS.LIFETIME.forEach((key, i) => {
        console.log(`${i + 1}. ${key}`);
    });
    
    console.log('\n⚠️ Only these keys will activate the extension.');
    console.log('💡 Any other key format will be rejected.');
};