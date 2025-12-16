
// content.js - Amazon Relay Pro - Load Board Search Version

// --- CONFIGURATION SELECTORS FOR LOAD BOARD ---
const SELECTORS = {
    loadItem: 'div[class*="load"]:not(.load-list)', // Individual load cards (not the container)
    refreshButton: [
        'button[aria-label="Refresh"]',
        'button:has(svg[data-icon="refresh"])',
        'button.css-q7ppch',
        'button[data-testid="refresh-button"]'
    ],
    // Payout and rate are in the same div for Load Board
    payoutRateContainer: '.css-1xqwq2z, .css-11tnikh, .css-1dk3tf8',
    bookButton: 'button:has-text("Book")',
    bookButtonAlt: 'button[class*="book"]',
    confirmBookingId: '#rlb-book-trip-confirm-booking-btn',
    confirmBookingClass: '.css-n0loux'
};

let isRunning = false;
let settings = {};
let loopTimeoutId = null;
let bookedCount = 0;
let isPaused = false;

let licenseCheckInterval = null;

// LICENSE VERIFICATION
async function verifyLicense() {
    return new Promise((resolve) => {
        chrome.storage.local.get(['relay_license', 'relay_activation_time'], (result) => {
            const license = result.relay_license;
            const activationTime = result.relay_activation_time;
            
            if (!license) {
                resolve({ valid: false, reason: 'no_license' });
                return;
            }
            
            // Valid demo keys
            const validDemoKeys = [
                'DEMO-1N2K3L4M5N-8H9J',
                'DEMO-1O3P5Q7R9S-2K4M',
                'DEMO-2A4B6C8D0E-5L7N'
            ];
            
            // Valid lifetime keys
            const validLifetimeKeys = [
                'LIFE-P6Q7R8S9T0-1S3T',
                'LIFE-U1V2W3X4Y5-5U7V',
                'LIFE-Z6A7B8C9D0-9W1X',
                'LIFE-E1F2G3H4I5-3Y5Z',
                'LIFE-J6K7L8M9N0-7A9B',
                'LIFE-Y1Z2A3B4C5-9G1H',
                'LIFE-D6E7F8G9H0-3I5J'
            ];
            
            // Lifetime license
            if (validLifetimeKeys.includes(license)) {
                resolve({ valid: true, type: 'lifetime' });
                return;
            }
            
            // Demo license
            if (validDemoKeys.includes(license)) {
                if (!activationTime) {
                    resolve({ valid: false, reason: 'invalid_demo' });
                    return;
                }
                
                const currentTime = Date.now();
                const elapsedTime = currentTime - activationTime;
                const timeRemaining = (5 * 60 * 1000) - elapsedTime;
                
                if (timeRemaining <= 0) {
                    resolve({ valid: false, reason: 'demo_expired' });
                    return;
                }
                
                resolve({ valid: true, type: 'demo', timeRemaining });
                return;
            }
            
            resolve({ valid: false, reason: 'invalid_format' });
        });
    });
}

function showLicenseError(reason) {
    let message = '';
    
    switch(reason) {
        case 'no_license':
            message = '⚠️ NO LICENSE FOUND\n\nPlease activate your license to use Amazon Relay Pro.';
            break;
        case 'demo_expired':
            message = '⚠️ DEMO LICENSE EXPIRED\n\nYour 5-minute demo has ended.\n\nPurchase a lifetime license to continue.';
            break;
        case 'invalid_demo':
        case 'invalid_format':
            message = '⚠️ INVALID LICENSE\n\nYour license key is invalid.\n\nPlease re-activate with a valid license key.';
            break;
        default:
            message = '⚠️ LICENSE ERROR\n\nPlease check your license and try again.';
    }
    
    // Show prominent overlay
    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.9);
        z-index: 999999;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: Arial, sans-serif;
    `;
    
    overlay.innerHTML = `
        <div style="
            background: white;
            padding: 40px;
            border-radius: 12px;
            max-width: 500px;
            text-align: center;
            box-shadow: 0 10px 50px rgba(0,0,0,0.5);
        ">
            <div style="font-size: 48px; margin-bottom: 20px;">🔒</div>
            <h2 style="color: #c62828; margin-bottom: 20px;">License Required</h2>
            <p style="color: #333; white-space: pre-line; line-height: 1.6;">${message}</p>
            <button onclick="this.parentElement.parentElement.remove()" style="
                margin-top: 30px;
                padding: 12px 30px;
                background: #FF9900;
                color: white;
                border: none;
                border-radius: 6px;
                font-size: 16px;
                font-weight: bold;
                cursor: pointer;
            ">Close</button>
        </div>
    `;
    
    document.body.appendChild(overlay);
}

function stopExtension() {
    isRunning = false;
    isPaused = false;
    clearTimeout(loopTimeoutId);
    loopTimeoutId = null;
    removeAllHighlights();
    
    if (licenseCheckInterval) {
        clearInterval(licenseCheckInterval);
        licenseCheckInterval = null;
    }
    
    chrome.storage.local.set({ isRunning: false });
    console.log("🛑 Amazon Relay Pro: Stopped");
}

function startLicenseMonitoring() {
    // Clear existing interval
    if (licenseCheckInterval) {
        clearInterval(licenseCheckInterval);
    }
    
    // Check license every 10 seconds while running
    licenseCheckInterval = setInterval(async () => {
        if (!isRunning) {
            clearInterval(licenseCheckInterval);
            return;
        }
        
        const status = await verifyLicense();
        
        if (!status.valid) {
            console.log("❌ License expired during runtime");
            showLicenseError(status.reason);
            stopExtension();
        }
    }, 10000);
}
// Initialize
chrome.storage.local.get(['isRunning', 'settings', 'bookedCount'], async (result) => {
    // Verify license before resuming
    const licenseStatus = await verifyLicense();
    
    if (!licenseStatus.valid) {
        console.log("❌ Amazon Relay Pro: No valid license. Extension disabled.");
        showLicenseError(licenseStatus.reason);
        return;
    }
    
    if (result.isRunning) {
        isRunning = true;
        settings = result.settings;
        bookedCount = result.bookedCount || 0;
        console.log("🚀 Amazon Relay Pro: Resuming...", settings);
        console.log("📜 License Type:", licenseStatus.type);
        startLoop();
        startLicenseMonitoring();
    }
});

// Listen for popup commands
chrome.runtime.onMessage.addListener(async (request, sender, sendResponse) => {
    // Verify license on every command
    const licenseStatus = await verifyLicense();
    
    if (!licenseStatus.valid) {
        console.log("❌ License verification failed:", licenseStatus.reason);
        showLicenseError(licenseStatus.reason);
        stopExtension();
        return;
    }
    
    if (request.action === "start") {
        isRunning = true;
        isPaused = false;
        settings = request.settings;
        bookedCount = 0;
        console.log("🚀 Amazon Relay Pro: Started with settings:", settings);
        console.log("📜 License Type:", licenseStatus.type);
        startLoop();
        startLicenseMonitoring();
    } else if (request.action === "stop") {
        stopExtension();
    }
});

function startLoop() {
    if (!isRunning) {
        console.log("❌ Not running - loop stopped");
        return;
    }
    
    if (isPaused) {
        console.log("⏸️ PAUSED - Extension stopped scanning until BOOK NOW is clicked");
        return;
    }

    // Step 1: Try to find and click Refresh Button (optional for load board)
    let btn = null;
    
    for (let selector of SELECTORS.refreshButton) {
        btn = document.querySelector(selector);
        if (btn) {
            console.log("🔄 Found refresh button with selector:", selector);
            break;
        }
    }
    
    if (!btn) {
        const buttons = document.querySelectorAll('button');
        for (let button of buttons) {
            if (button.textContent.toLowerCase().includes('refresh') || 
                button.getAttribute('aria-label')?.toLowerCase().includes('refresh')) {
                btn = button;
                console.log("🔄 Found refresh button by text search");
                break;
            }
        }
    }
    
    if (btn) {
        btn.click();
        console.log("✅ Refresh clicked successfully");
    } else {
        console.log("ℹ️ No refresh button found - scanning current loads");
    }

    // Step 2: Wait for DOM update then scan
    setTimeout(() => {
        if (!isRunning || isPaused) {
            console.log("⏹️ Scan cancelled - state changed during delay");
            return;
        }
        
        scanAndHighlight();
    }, 500);
}

function scheduleNextLoop() {
    if (!isRunning) {
        console.log("⏹️ Not scheduling next loop - extension stopped");
        return;
    }
    
    if (isPaused) {
        console.log("⏸️ Not scheduling next loop - paused on match");
        return;
    }
    
    const randomMs = Math.floor(Math.random() * (settings.randomizerMs || 0));
    const delay = (settings.refreshMs || 200) + randomMs;
    
    console.log(`⏱️ Next refresh in ${delay}ms`);
    loopTimeoutId = setTimeout(startLoop, delay);
}

function scanAndHighlight() {
    if (!isRunning || isPaused) {
        console.log("⏹️ Scan aborted - state changed");
        return;
    }

    // Get all load items (excluding the container)
    const allLoads = document.querySelectorAll(SELECTORS.loadItem);
    const loads = Array.from(allLoads).filter(el => 
        !el.classList.contains('load-list') && 
        el.innerText.includes('CAD') && 
        el.innerText.includes('/mi')
    );
    
    console.log(`🔍 Scanning ${loads.length} loads...`);
    
    removeAllHighlights();

    let matchingLoads = [];

    for (let load of loads) {
        if (!isRunning) break;

        const data = parseLoadData(load);

        if (isMatch(data)) {
            matchingLoads.push({ load, data });
        }
    }

    if (matchingLoads.length > 0) {
        console.log(`✅ Found ${matchingLoads.length} matching loads`);
        
        // Calculate scores
        matchingLoads.forEach(match => {
            match.score = match.data.payout * match.data.rate;
        });
        
        // Sort by score (highest first)
        matchingLoads.sort((a, b) => b.score - a.score);
        
        // Log top 3 candidates
        console.log("\n🏆 TOP MATCHES:");
        matchingLoads.slice(0, 3).forEach((match, i) => {
            console.log(`${i + 1}. Score: ${match.score.toFixed(2)} | Payout: $${match.data.payout} | Rate: $${match.data.rate}/mi | Stops: ${match.data.stops}`);
        });
        
        const bestMatch = matchingLoads[0];
        console.log("\n🥇 BEST LOAD SELECTED:");
        console.log(`   💰 Payout: $${bestMatch.data.payout}`);
        console.log(`   📊 Rate: $${bestMatch.data.rate}/mi`);
        console.log(`   🎯 Score: ${bestMatch.score.toFixed(2)}`);
        console.log(`   🛒 Stops: ${bestMatch.data.stops}`);
        console.log(`   ⏱️ Duration: ${bestMatch.data.duration} minutes`);
        
        // Highlight the best load
        highlightLoad(bestMatch.load, bestMatch.data);
        
        // Play alert sound
        playAlert();
        
        // PAUSE scanning
        isPaused = true;
        
        if (loopTimeoutId) {
            clearTimeout(loopTimeoutId);
            loopTimeoutId = null;
        }
        
        console.log("\n⏸️ 🚨 SCANNING PAUSED 🚨");
        console.log("🔴 Extension has STOPPED refreshing completely");
        console.log("👉 Click 'BOOK NOW' button to book this load");
        console.log("👉 OR click 'STOP' button in popup to cancel");
        
    } else {
        console.log("❌ No matching loads found with current filters");
        scheduleNextLoop();
    }
}

function parseLoadData(loadElement) {
    const text = loadElement.innerText;
    
    // === PARSE PAYOUT AND RATE (Load Board format) ===
    let payout = 0;
    let rate = 0;
    
    // Load board shows: "CAD 660.31" and "CAD 4.30/mi"
    const payoutMatch = text.match(/CAD\s*([0-9,]+\.?[0-9]*)/);
    if (payoutMatch) {
        payout = parseFloat(payoutMatch[1].replace(/,/g, ''));
    }
    
    const rateMatch = text.match(/CAD\s*([0-9.]+)\s*\/\s*mi/i);
    if (rateMatch) {
        rate = parseFloat(rateMatch[1]);
    }
    
    // Fallback: Try to find in specific container
    const container = loadElement.querySelector(SELECTORS.payoutRateContainer);
    if (container && payout === 0) {
        const containerText = container.textContent;
        const cad1 = containerText.match(/CAD\s*([0-9,]+\.?[0-9]*)/);
        const cad2 = containerText.match(/CAD\s*([0-9.]+)\s*\/\s*mi/i);
        
        if (cad1) payout = parseFloat(cad1[1].replace(/,/g, ''));
        if (cad2) rate = parseFloat(cad2[1]);
    }

    // === PARSE STOPS ===
    // Load board format shows stops as numbers (1, 2, etc.)
    let stops = 2; // Default to 2 (pickup + delivery)
    
    // Look for stop indicators
    const stopMatch = text.match(/(\d+)\s*stop/gi);
    if (stopMatch) {
        stops = parseInt(stopMatch[0]);
    }
    
    // Count numbered locations (1, 2, etc.)
    const locationNumbers = text.match(/^\d+$/gm);
    if (locationNumbers && locationNumbers.length > stops) {
        stops = locationNumbers.length;
    }

    // === PARSE DURATION ===
    let duration = 0;
    
    // Load board shows: "2h 11m"
    const durationMatch = text.match(/(\d+)h\s*(\d+)m/i);
    if (durationMatch) {
        const hours = parseInt(durationMatch[1]) || 0;
        const mins = parseInt(durationMatch[2]) || 0;
        duration = (hours * 60) + mins;
    }
    
    // Also try "153.6 mi"
    const milesMatch = text.match(/(\d+\.?\d*)\s*mi/i);
    if (milesMatch && duration === 0 && rate > 0) {
        const miles = parseFloat(milesMatch[1]);
        // Estimate: 55 mph average
        duration = Math.round((miles / 55) * 60);
    }

    return {
        payout,
        rate,
        stops,
        duration,
        fullText: text.toUpperCase(),
        rawElement: loadElement
    };
}

function isMatch(data) {
    if (data.payout < settings.minPayout) return false;
    if (data.rate < settings.minRate) return false;
    if (data.stops > settings.maxStops) return false;

    if (settings.excludeList && settings.excludeList.length > 0) {
        for (let tag of settings.excludeList) {
            if (data.fullText.includes(tag)) return false;
        }
    }
    
    if (settings.rangeMin && data.duration > 0 && data.duration < settings.rangeMin) return false;
    if (settings.rangeMax && data.duration > 0 && data.duration > settings.rangeMax) return false;
    
    return true;
}

function removeAllHighlights() {
    document.querySelectorAll('.relay-highlight').forEach(el => {
        el.classList.remove('relay-highlight');
        el.style.border = "";
        el.style.backgroundColor = "";
        el.style.position = "";
        el.style.boxShadow = "";
        el.style.outline = "";
    });
    
    document.querySelectorAll('.relay-book-now-btn').forEach(btn => {
        btn.remove();
    });
}

function highlightLoad(loadElement, data) {
    console.log("🎨 APPLYING HIGHLIGHT TO LOAD...");
    
    loadElement.classList.add('relay-highlight');
    
    // ULTRA-VISIBLE styling
    loadElement.style.setProperty('border', '8px solid #00FF00', 'important');
    loadElement.style.setProperty('background-color', 'rgba(0, 255, 0, 0.3)', 'important');
    loadElement.style.setProperty('position', 'relative', 'important');
    loadElement.style.setProperty('box-shadow', '0 0 50px rgba(0, 255, 0, 1), inset 0 0 30px rgba(0, 255, 0, 0.5)', 'important');
    loadElement.style.setProperty('z-index', '9999', 'important');
    loadElement.style.setProperty('outline', '5px dashed #FFD700', 'important');
    loadElement.style.setProperty('outline-offset', '5px', 'important');

    // Create BOOK NOW button
    const bookNowBtn = document.createElement('button');
    bookNowBtn.className = 'relay-book-now-btn';
    bookNowBtn.innerHTML = `
        <div style="text-align: center;">
            <div style="font-size: 24px; font-weight: bold; margin-bottom: 8px;">🎯 BOOK THIS LOAD 🎯</div>
            <div style="font-size: 16px; font-weight: 600;">💰 CAD $${data.payout} • 📊 $${data.rate}/mi</div>
            <div style="font-size: 13px; margin-top: 5px; opacity: 0.95;">Score: ${(data.payout * data.rate).toFixed(0)} • Stops: ${data.stops}</div>
        </div>
    `;
    
    bookNowBtn.style.cssText = `
        position: fixed !important;
        top: 50% !important;
        left: 50% !important;
        transform: translate(-50%, -50%) !important;
        background: linear-gradient(135deg, #FF9900 0%, #FF6600 100%) !important;
        color: white !important;
        font-weight: bold !important;
        padding: 25px 45px !important;
        border: 5px solid #FFD700 !important;
        border-radius: 15px !important;
        cursor: pointer !important;
        z-index: 999999 !important;
        box-shadow: 0 10px 40px rgba(255, 153, 0, 1), 0 0 60px rgba(255, 215, 0, 0.8) !important;
        transition: all 0.3s ease !important;
        text-transform: uppercase !important;
        letter-spacing: 2px !important;
        animation: bookNowPulse 1s infinite !important;
        min-width: 350px !important;
        backdrop-filter: blur(10px) !important;
    `;

    bookNowBtn.onmouseenter = () => {
        bookNowBtn.style.setProperty('background', 'linear-gradient(135deg, #FFB133 0%, #FF7700 100%)', 'important');
        bookNowBtn.style.setProperty('transform', 'translate(-50%, -50%) scale(1.15)', 'important');
    };
    
    bookNowBtn.onmouseleave = () => {
        bookNowBtn.style.setProperty('background', 'linear-gradient(135deg, #FF9900 0%, #FF6600 100%)', 'important');
        bookNowBtn.style.setProperty('transform', 'translate(-50%, -50%) scale(1)', 'important');
    };

    bookNowBtn.onclick = async (e) => {
        e.stopPropagation();
        e.preventDefault();
        
        console.log("🖱️ BOOK NOW button clicked!");
        
        if (settings.autoBook && bookedCount < settings.bookLimit) {
            bookNowBtn.disabled = true;
            bookNowBtn.style.opacity = "0.6";
            bookNowBtn.innerHTML = `
                <div style="text-align: center;">
                    <div style="font-size: 20px; font-weight: bold;">⏳ BOOKING...</div>
                    <div style="font-size: 12px; margin-top: 5px;">Please wait...</div>
                </div>
            `;
            
            await directBook(loadElement, data);
        } else {
            alert(`📦 BEST LOAD FOUND!\n\n💰 Payout: CAD $${data.payout}\n📊 Rate: $${data.rate}/mi\n🛒 Stops: ${data.stops}\n🎯 Score: ${(data.payout * data.rate).toFixed(2)}\n\n${settings.autoBook ? '⚠️ Booking limit reached!' : '👉 Auto-booking is OFF'}\n\nClick the blue "Book" button on the load to book manually.`);
        }
    };

    document.body.appendChild(bookNowBtn);
    
    loadElement.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'center',
        inline: 'center'
    });
    
    console.log("✅ BOOK NOW button displayed!");
    console.log("🌟 Load highlighted with GREEN border and GOLD outline");
}

async function directBook(loadElement, data) {
    console.log("📦 Starting booking process...");

    try {
        // Find the Book button in the highlighted load
        const bookBtn = loadElement.querySelector('button');
        if (!bookBtn || !bookBtn.textContent.includes('Book')) {
            throw new Error("Book button not found in load element");
        }
        
        bookBtn.click();
        console.log("✅ Book button clicked");
        
        // Wait for confirmation modal
        await sleep(500);
        const confirmBtn = document.querySelector(`${SELECTORS.confirmBookingId}, ${SELECTORS.confirmBookingClass}`);
        if (confirmBtn) {
            confirmBtn.click();
            console.log("✅ Booking confirmed!");
        } else {
            console.log("⚠️ No confirmation needed or already booked");
        }
        
        bookedCount++;
        chrome.storage.local.set({ bookedCount: bookedCount });
        
        if (bookedCount >= settings.bookLimit) {
            console.log("🎯 Booking limit reached!");
            alert(`✅ Successfully booked ${bookedCount} loads! Limit reached.`);
            isRunning = false;
            isPaused = false;
            chrome.storage.local.set({ isRunning: false });
        } else {
            console.log(`✅ Booked ${bookedCount}/${settings.bookLimit} - Resuming scan in 3 seconds...`);
            await sleep(3000);
            
            isPaused = false;
            removeAllHighlights();
            startLoop();
        }
        
    } catch (error) {
        console.error("❌ Booking failed:", error);
        alert("❌ Booking failed: " + error.message + "\n\nPlease book manually and restart the extension.");
        
        isPaused = false;
        removeAllHighlights();
        startLoop();
    }
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function playAlert() {
    const audio = new Audio(chrome.runtime.getURL('sounds/alert.mp3'));
    audio.play().catch(e => console.log("Audio play failed:", e));
    
    if (Notification.permission === "granted") {
        new Notification("🎯 Best Load Found!", {
            body: "Check Amazon Relay - BOOK NOW button is ready!",
            icon: chrome.runtime.getURL('icons/icon48.png')
        });
    }
}

// Add CSS for animations
const style = document.createElement('style');
style.textContent = `
    .relay-highlight {
        animation: relayPulse 1.5s infinite !important;
    }
    
    @keyframes relayPulse {
        0%, 100% { 
            box-shadow: 0 0 50px rgba(0, 255, 0, 1) !important;
            transform: scale(1) !important;
        }
        50% { 
            box-shadow: 0 0 80px rgba(0, 255, 0, 1), 0 0 40px rgba(255, 215, 0, 0.8) !important;
            transform: scale(1.02) !important;
        }
    }
    
    @keyframes bookNowPulse {
        0%, 100% {
            box-shadow: 0 10px 40px rgba(255, 153, 0, 1), 0 0 60px rgba(255, 215, 0, 0.8) !important;
        }
        50% {
            box-shadow: 0 15px 50px rgba(255, 153, 0, 1), 0 0 80px rgba(255, 215, 0, 1) !important;
        }
    }
    
    .relay-book-now-btn {
        pointer-events: auto !important;
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
    }
`;
document.head.appendChild(style);

window.debugRelayPro = () => {
    console.log("=== RELAY PRO DEBUG ===");
    console.log("Settings:", settings);
    console.log("Is Running:", isRunning);
    console.log("Is Paused:", isPaused);
    console.log("Booked Count:", bookedCount);
    console.log("Pending Timeout:", loopTimeoutId ? "Yes" : "No");
    
    const loads = document.querySelectorAll(SELECTORS.loadItem);
    console.log("Total loads found:", loads.length);
    
    const filtered = Array.from(loads).filter(el => 
        !el.classList.contains('load-list') && 
        el.innerText.includes('CAD') && 
        el.innerText.includes('/mi')
    );
    
    console.log("Filtered loads:", filtered.length);
    
    let allLoads = [];
    filtered.forEach((load, i) => {
        const data = parseLoadData(load);
        data.score = data.payout * data.rate;
        allLoads.push(data);
        console.log(`Load ${i+1}: Payout=$${data.payout} Rate=$${data.rate}/mi Score=${data.score.toFixed(2)}`);
    });
    
    allLoads.sort((a, b) => b.score - a.score);
    if (allLoads.length > 0) {
        console.log("\n🏆 BEST LOAD:");
        console.log(allLoads[0]);
    }
};