/**
 * LIVE LAUNCH SCRIPT - "The Thinker"
 * Bypasses API Server to run the Advanced Bot directly.
 * Uses Cloud Persistence (Firebase) and Global Context Logic.
 */

const AdvancedTradingBot = require('./trading-engine/bot');
const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// 1. CLEAR LOCK (Force Takeover)
const LOCK_FILE = path.join(__dirname, 'trading-engine', 'bot.lock');
if (fs.existsSync(LOCK_FILE)) {
    console.log("🔓 Clearing existing lock file...");
    fs.unlinkSync(LOCK_FILE);
}

// 2. INIT CLOUD DATABASE
try {
    admin.initializeApp({
        projectId: 'cheese-trading-bot-a72d2'
    });
    console.log('✅ Firebase initialized');
} catch (e) {
    console.log('⚠️ Firebase Error:', e.message);
}
const db = admin.firestore();

// 3. CONFIGURATION (Strict Safety)
const config = {
    // Networks configuration
    networks: {
        bsc: {
            rpc: 'https://bsc-dataseed1.binance.org',
            router: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
            usdt: '0x55d398326f99059fF775485246999027B3197955',
            weth: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
            chainId: 56,
            usdtDecimals: 18
        },
        polygon: {
            rpc: 'https://polygon-rpc.com',
            router: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
            usdt: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
            weth: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
            chainId: 137,
            usdtDecimals: 6
        },
        ethereum: {
            rpc: 'https://eth.llamarpc.com',
            router: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D',
            usdt: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
            weth: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
            chainId: 1,
            usdtDecimals: 6
        }
    },
    // Trading Parameters
    minTradeSize: 40,        // Minimum $40 to dilute gas
    maxTradeSize: 100,       // Cap for safety
    maxSlippage: 1.0,        // 1% max slippage
    minProfitPercent: 1.5,   // 1.5% Target (after gas)
    stopLossPercent: 10.0,   // 10% Hard Stop
    takeProfitPercent: 10.0,
    enableAI: true,
    paperTrading: false       // LIVE MODE [CAUTION]
};

// 4. LAUNCH
async function launch() {
    console.log("\n🚀 LAUNCHING 'THE THINKER' BOT (LIVE MODE)...");

    // Instantiate with DB
    const bot = new AdvancedTradingBot(config, db);

    // Legacy Key from user script
    const PRIVATE_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

    // Connect
    const connected = await bot.connectWalletDirect(PRIVATE_KEY);
    if (!connected.success) {
        console.error("❌ Wallet Connection Failed!");
        process.exit(1);
    }

    console.log(`✅ Wallet Connected: ${bot.walletAddress}`);
    console.log(`🧠 AI Brain: Cloud Sync Enabled`);

    // Start Loop
    bot.start(['scalper', 'smart-exit']); // Strategies
}

launch().catch(err => console.error("FATAL:", err));
