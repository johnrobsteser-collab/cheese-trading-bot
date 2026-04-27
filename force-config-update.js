const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Init Firebase
try {
    admin.initializeApp({
        projectId: 'cheese-trading-bot-a72d2'
    });
    console.log('✅ Firebase initialized');
} catch (e) {
    if (e.code !== 'app/duplicate-app') console.error('Firebase Error:', e);
}

const db = admin.firestore();
const CONFIGS_COLLECTION = 'botConfigs';
const CONFIG_FILE = path.join(__dirname, 'user-configs.json');

async function update() {
    if (!fs.existsSync(CONFIG_FILE)) {
        console.error("❌ No user-configs.json found!");
        return;
    }

    const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));

    for (const [wallet, configData] of Object.entries(data)) {
        console.log(`Updating config for ${wallet}...`);
        await db.collection(CONFIGS_COLLECTION).doc(wallet).set(configData);
        console.log(`✅ Synced to Cloud: MinTrade=${configData.config.minTradeSize}, MaxTrade=${configData.config.maxTradeSize}, SL=${configData.config.stopLossPercent}%`);
    }
}

update().then(() => {
    console.log("Done.");
    process.exit(0);
}).catch(e => console.error(e));
