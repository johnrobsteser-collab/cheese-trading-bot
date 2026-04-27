const admin = require('firebase-admin');

// 1. Init Firebase (Same as server.js)
try {
    admin.initializeApp({
        projectId: 'cheese-trading-bot-a72d2'
    });
    console.log('✅ Firebase initialized');
} catch (e) {
    console.log('⚠️ Firebase Error:', e.message);
}

const db = admin.firestore();

async function verifyCloud() {
    console.log("☁️ Testing Cloud Persistence...");

    // Test Write
    try {
        await db.collection('bot_tests').doc('verify_script').set({
            timestamp: new Date().toISOString(),
            status: 'Cloud Active'
        });
        console.log("✅ WRITE SUCCESS: Wrote to 'bot_tests/verify_script'");
    } catch (e) {
        console.error("❌ WRITE FAILED:", e.message);
    }

    // Test Q-Agent Loading (Mocking)
    /*
    const AdvancedTradingBot = require('./trading-engine/bot');
    const bot = new AdvancedTradingBot({}, db);
    await bot.scalper.brain.saveBrain();
    console.log("✅ BRAIN SAVE Triggered");
    */
}

verifyCloud();
