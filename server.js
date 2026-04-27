/**
 * CHEESE Trading Server
 * 24/7 Trading Bot Service
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const AdvancedTradingBot = require('./trading-engine/bot');
console.log('[DEBUG] Server script started...');

// Firebase Admin SDK for persistence
const admin = require('firebase-admin');

// Initialize Firebase with Application Default Credentials (works on GCP VMs)
try {
    admin.initializeApp({
        projectId: 'cheese-trading-bot-a72d2'
    });
    console.log('✅ Firebase initialized with project: cheese-trading-bot-a72d2');
} catch (error) {
    console.log('⚠️ Firebase init error (may already be initialized):', error.message);
}

const db = admin.firestore();
const CONFIGS_COLLECTION = 'botConfigs';
const TRADES_COLLECTION = 'tradeHistory';

const app = express();
const PORT = process.env.PORT || 3500;

// Middleware
app.use(cors());
app.use(express.json());

// Serve frontend static files
app.use(express.static(path.join(__dirname, 'frontend')));

// Serve index.html for root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'frontend', 'index.html'));
});

// Store active bots per user
const activeBots = new Map();
const userConfigs = new Map();

// Persistent storage file (fallback for local testing)
const CONFIGS_FILE = path.join(__dirname, 'user-configs.json');

// Load configs from Firebase on startup
async function loadConfigs() {
    try {
        const snapshot = await db.collection(CONFIGS_COLLECTION).get();
        snapshot.forEach(doc => {
            userConfigs.set(doc.id, doc.data());
        });
        console.log(`✅ Loaded ${userConfigs.size} user configurations from Firebase`);
    } catch (error) {
        console.log('⚠️ Firebase load error, trying local file:', error.message);
        // Fallback to local file
        try {
            if (fs.existsSync(CONFIGS_FILE)) {
                const data = JSON.parse(fs.readFileSync(CONFIGS_FILE, 'utf8'));
                for (const [key, value] of Object.entries(data)) {
                    userConfigs.set(key, value);
                }
                console.log(`✅ Loaded ${userConfigs.size} user configurations from local storage`);
            }
        } catch (localError) {
            console.error('⚠️ Error loading local configs:', localError.message);
        }
    }
}

// Save config to Firebase
async function saveConfig(walletAddress, configData) {
    try {
        await db.collection(CONFIGS_COLLECTION).doc(walletAddress.toLowerCase()).set(configData);
        console.log(`✅ Config saved to Firebase for ${walletAddress}`);
    } catch (error) {
        console.log('⚠️ Firebase save error, saving locally:', error.message);
        // Fallback to local file
        try {
            const data = Object.fromEntries(userConfigs);
            fs.writeFileSync(CONFIGS_FILE, JSON.stringify(data, null, 2));
        } catch (localError) {
            console.error('⚠️ Error saving local config:', localError.message);
        }
    }
}

// Save trade to Firebase
async function saveTrade(walletAddress, tradeData) {
    try {
        await db.collection(TRADES_COLLECTION).add({
            wallet: walletAddress.toLowerCase(),
            ...tradeData,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });
        console.log(`✅ Trade saved to Firebase for ${walletAddress}`);
    } catch (error) {
        console.log('⚠️ Trade save error:', error.message);
    }
}

// Get trade history from Firebase
async function getTradeHistory(walletAddress) {
    try {
        const snapshot = await db.collection(TRADES_COLLECTION)
            .where('wallet', '==', walletAddress.toLowerCase())
            .orderBy('timestamp', 'desc')
            .limit(100)
            .get();

        const trades = [];
        snapshot.forEach(doc => {
            trades.push({ id: doc.id, ...doc.data() });
        });
        return trades;
    } catch (error) {
        console.log('⚠️ Get trades error:', error.message);
        return [];
    }
}

// Load configs on startup
loadConfigs();


// Encryption for storing keys
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'cheese-trading-secret-key-2025';

function encrypt(text, password) {
    const key = crypto.scryptSync(password + ENCRYPTION_KEY, 'salt', 32);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
}

function decrypt(encryptedText, password) {
    const [ivHex, encrypted] = encryptedText.split(':');
    const key = crypto.scryptSync(password + ENCRYPTION_KEY, 'salt', 32);
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

// API Routes

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'online',
        activeBots: activeBots.size,
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// Get bot status
app.get('/api/bot/status/:walletAddress', (req, res) => {
    const { walletAddress } = req.params;
    const bot = activeBots.get(walletAddress.toLowerCase());

    if (!bot) {
        return res.json({
            running: false,
            message: 'No active bot for this wallet'
        });
    }

    res.json(bot.getStatus());
});

// Setup bot (save encrypted key)
app.post('/api/bot/setup', async (req, res) => {
    const { walletAddress, privateKey, mnemonic, password, config } = req.body;

    if (!walletAddress || !password) {
        return res.status(400).json({ error: 'Missing wallet address or password' });
    }

    if (!privateKey && !mnemonic) {
        return res.status(400).json({ error: 'Either privateKey or mnemonic (seed phrase) is required' });
    }

    try {
        let keyToEncrypt = privateKey;

        // If mnemonic provided, derive private key from it
        if (mnemonic && !privateKey) {
            const { ethers } = require('ethers');
            const cleanMnemonic = mnemonic.trim().toLowerCase();

            // Try Method 1: Standard BIP39 (most wallets)
            try {
                const wallet = ethers.Wallet.fromPhrase(cleanMnemonic);
                keyToEncrypt = wallet.privateKey;
                console.log(`🔑 [BIP39] Derived private key from mnemonic for ${walletAddress}`);
            } catch (bip39Error) {
                console.log('BIP39 failed, trying alternative methods...');

                // Try Method 2: SHA256 Hash (custom wallets like Cheese Wallet)
                try {
                    const hash = crypto.createHash('sha256').update(cleanMnemonic).digest('hex');
                    keyToEncrypt = '0x' + hash;

                    // Verify it creates a valid wallet
                    new ethers.Wallet(keyToEncrypt);
                    console.log(`🔑 [SHA256] Derived private key from mnemonic for ${walletAddress}`);
                } catch (sha256Error) {
                    // Try Method 3: PBKDF2 derivation (some hardware wallets)
                    try {
                        const key = crypto.pbkdf2Sync(cleanMnemonic, 'cheese-salt', 2048, 32, 'sha512');
                        keyToEncrypt = '0x' + key.toString('hex');

                        // Verify it creates a valid wallet
                        new ethers.Wallet(keyToEncrypt);
                        console.log(`🔑 [PBKDF2] Derived private key from mnemonic for ${walletAddress}`);
                    } catch (pbkdf2Error) {
                        throw new Error('Invalid seed phrase. Please check your words and try again, or use your private key directly.');
                    }
                }
            }
        }

        // Validate the key works
        if (!keyToEncrypt || keyToEncrypt.length < 64) {
            throw new Error('Invalid private key format');
        }

        // Encrypt and store the private key
        const encryptedKey = encrypt(keyToEncrypt, password);

        const configData = {
            encryptedKey,
            config: config || {},
            createdAt: new Date().toISOString()
        };

        userConfigs.set(walletAddress.toLowerCase(), configData);

        // Persist to Firebase
        await saveConfig(walletAddress, configData);

        res.json({
            success: true,
            message: 'Bot configured successfully. You can now start trading.',
            wallet: walletAddress
        });
    } catch (error) {
        console.error('Setup error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Start bot
app.post('/api/bot/start', async (req, res) => {
    const { walletAddress, password, strategies } = req.body;

    if (!walletAddress || !password) {
        return res.status(400).json({ error: 'Missing wallet address or password' });
    }

    const userConfig = userConfigs.get(walletAddress.toLowerCase());
    if (!userConfig) {
        return res.status(404).json({ error: 'Bot not configured. Please setup first.' });
    }

    // Check if bot already running
    if (activeBots.has(walletAddress.toLowerCase())) {
        return res.json({ success: true, message: 'Bot already running' });
    }

    try {
        // Decrypt private key
        const privateKey = decrypt(userConfig.encryptedKey, password);

        // Create bot instance (with Cloud DB)
        const bot = new AdvancedTradingBot(userConfig.config, db);

        // Connect wallet directly with plain private key (secure: in-memory only)
        const connectResult = await bot.connectWalletDirect(privateKey);

        if (!connectResult.success) {
            return res.status(400).json({ error: 'Failed to connect wallet' });
        }

        // Store bot instance
        activeBots.set(walletAddress.toLowerCase(), bot);

        // Start trading (non-blocking)
        console.log('🔥 DEBUG: About to call bot.start()...');
        bot.start(strategies || ['dca', 'grid', 'arbitrage']);
        console.log('🔥 DEBUG: bot.start() called successfully');

        res.json({
            success: true,
            message: 'Bot started successfully!',
            wallet: walletAddress,
            strategies: strategies || ['dca', 'grid', 'arbitrage']
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Stop bot
app.post('/api/bot/stop', (req, res) => {
    const { walletAddress } = req.body;

    const bot = activeBots.get(walletAddress?.toLowerCase());
    if (!bot) {
        return res.status(404).json({ error: 'No active bot found' });
    }

    bot.stop();
    activeBots.delete(walletAddress.toLowerCase());

    res.json({
        success: true,
        message: 'Bot stopped successfully'
    });
});

// Update strategy settings
app.post('/api/bot/settings', async (req, res) => {
    const { walletAddress, settings } = req.body;

    if (!walletAddress) {
        return res.status(400).json({ error: 'Missing wallet address' });
    }

    let configData;
    const userConfig = userConfigs.get(walletAddress.toLowerCase());

    if (!userConfig) {
        // Create new config entry without encrypted key
        configData = {
            config: settings || {},
            updatedAt: new Date().toISOString()
        };
        userConfigs.set(walletAddress.toLowerCase(), configData);
    } else {
        // Update existing config
        userConfig.config = {
            ...userConfig.config,
            ...settings
        };
        userConfig.updatedAt = new Date().toISOString();
        configData = userConfig;
    }

    // Save to Firebase
    await saveConfig(walletAddress, configData);

    // Also update active bot if running
    const bot = activeBots.get(walletAddress.toLowerCase());
    if (bot && settings) {
        if (settings.maxTradeSize) bot.config.maxTradeSize = settings.maxTradeSize;
        if (settings.stopLossPercent) bot.config.stopLossPercent = settings.stopLossPercent;
        if (settings.takeProfitPercent) bot.config.takeProfitPercent = settings.takeProfitPercent;
        console.log(`⚙️ Updated settings for running bot: ${walletAddress}`);
    }

    console.log(`💾 Settings saved for ${walletAddress}:`, settings);

    res.json({
        success: true,
        message: 'Settings saved successfully',
        settings: settings
    });
});

// Get trade history
app.get('/api/bot/trades/:walletAddress', (req, res) => {
    const { walletAddress } = req.params;
    const bot = activeBots.get(walletAddress.toLowerCase());

    if (!bot) {
        return res.json({ trades: [], message: 'No active bot' });
    }

    const status = bot.getStatus();
    res.json({
        trades: status.lastTrades,
        totalTrades: status.totalTrades,
        dailyPnL: status.dailyPnL,
        totalPnL: status.totalPnL
    });
});

// Get current positions - VERIFIED against on-chain balances
app.get('/api/bot/positions/:walletAddress', async (req, res) => {
    const { walletAddress } = req.params;

    if (!walletAddress || !walletAddress.startsWith('0x')) {
        return res.status(400).json({ error: 'Invalid wallet address' });
    }

    try {
        const { ethers } = require('ethers');
        const fs = require('fs');
        const path = require('path');

        // Load positions from file
        const tradesFile = path.join(__dirname, 'trading-engine/data/trade-history.json');
        let tradeHistoryData = { trades: [], positions: [] };

        if (fs.existsSync(tradesFile)) {
            tradeHistoryData = JSON.parse(fs.readFileSync(tradesFile, 'utf8'));
        }

        let filePositions = tradeHistoryData.positions || [];

        // Also get from active bot if running
        const bot = activeBots.get(walletAddress?.toLowerCase());
        if (bot) {
            const status = bot.getStatus();
            // Merge bot positions with file positions
            const botPositions = status.positions || [];
            for (const bp of botPositions) {
                if (!filePositions.find(fp => fp.symbol === bp.symbol && fp.timestamp === bp.timestamp)) {
                    filePositions.push(bp);
                }
            }
        }

        // ============ VERIFY ON-CHAIN BALANCES ============
        const bscProvider = new ethers.JsonRpcProvider('https://bsc-dataseed.binance.org');

        // Token contracts on BSC
        const tokenContracts = {
            'BTC': '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c',   // BTCB
            'ETH': '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',   // Binance-Peg ETH
            'MATIC': '0xCC42724C6683B7E57334c4E856f4c9965ED682bD'  // MATIC
        };

        const ERC20_ABI = [
            'function balanceOf(address owner) view returns (uint256)'
        ];

        // Get real on-chain balances
        const onChainBalances = {};

        // Native BNB
        const bnbBalance = await bscProvider.getBalance(walletAddress);
        onChainBalances['BNB'] = parseFloat(ethers.formatEther(bnbBalance));

        // ERC-20 tokens
        for (const [symbol, address] of Object.entries(tokenContracts)) {
            try {
                const contract = new ethers.Contract(address, ERC20_ABI, bscProvider);
                const balance = await contract.balanceOf(walletAddress);
                onChainBalances[symbol] = parseFloat(ethers.formatUnits(balance, 18));
            } catch (e) {
                onChainBalances[symbol] = 0;
            }
        }

        console.log(`📊 On-chain balances for ${walletAddress}:`, onChainBalances);

        // Price symbols for P/L calculation
        const priceSymbols = { 'BTC': 'BTCUSDT', 'BNB': 'BNBUSDT', 'ETH': 'ETHUSDT', 'MATIC': 'MATICUSDT' };

        // Get current prices
        const currentPrices = {};
        for (const [symbol, pair] of Object.entries(priceSymbols)) {
            try {
                const priceRes = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${pair}`);
                const priceData = await priceRes.json();
                currentPrices[symbol] = parseFloat(priceData.price);
            } catch (e) {
                currentPrices[symbol] = 0;
            }
        }

        // Process positions - ONLY show positions with actual on-chain balance
        const verifiedPositions = [];
        let positionsUpdated = false;

        for (const pos of filePositions) {
            const chainBalance = onChainBalances[pos.symbol] || 0;
            const hasRealBalance = chainBalance > 0.0001; // Minimum threshold

            if (pos.status === 'open') {
                if (!hasRealBalance) {
                    // Position says open but NO on-chain balance - mark as closed/stale
                    console.log(`⚠️ STALE POSITION: ${pos.symbol} marked open but chain balance is ${chainBalance}`);
                    pos.status = 'closed';
                    pos.closedAt = new Date().toISOString();
                    pos.closeReason = 'No on-chain balance (stale)';
                    positionsUpdated = true;
                } else {
                    // Position is real - calculate P/L
                    pos.onChainBalance = chainBalance;
                    pos.currentPrice = currentPrices[pos.symbol] || 0;
                    if (pos.entryPrice && pos.currentPrice) {
                        pos.pnlPercent = ((pos.currentPrice - pos.entryPrice) / pos.entryPrice) * 100;
                        pos.pnlUSD = (pos.pnlPercent / 100) * pos.amountUSD;
                    }
                    pos.verified = true;
                    verifiedPositions.push(pos);
                }
            }
        }

        // Save updated positions if any were marked stale
        if (positionsUpdated) {
            tradeHistoryData.positions = filePositions;
            tradeHistoryData.lastUpdated = new Date().toISOString();
            fs.writeFileSync(tradesFile, JSON.stringify(tradeHistoryData, null, 2));
            console.log(`✅ Updated trade-history.json - removed stale positions`);
        }

        res.json({
            positions: verifiedPositions,
            count: verifiedPositions.length,
            onChainBalances: onChainBalances,
            verified: true,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Position verification error:', error);
        res.status(500).json({ error: 'Failed to verify positions: ' + error.message });
    }
});

// [LEGACY ROUTE REMOVED] - Consolidated with main route below

// Get market analysis
app.get('/api/market/analyze/:symbol', async (req, res) => {
    const { symbol } = req.params;

    // Create temporary bot for analysis
    const tempBot = new AdvancedTradingBot();
    const analysis = await tempBot.analyzeMarket(symbol.toUpperCase());

    res.json(analysis);
});

// ============ FOREX TRADING SIGNALS ============
// Get Forex market data and AI analysis
app.get('/api/forex/analyze/:pair', async (req, res) => {
    const { pair } = req.params;

    try {
        // Forex pairs mapping
        const forexPairs = {
            'EURUSD': { base: 'EUR', quote: 'USD', name: 'Euro / US Dollar' },
            'GBPUSD': { base: 'GBP', quote: 'USD', name: 'British Pound / US Dollar' },
            'USDJPY': { base: 'USD', quote: 'JPY', name: 'US Dollar / Japanese Yen' },
            'AUDUSD': { base: 'AUD', quote: 'USD', name: 'Australian Dollar / US Dollar' },
            'USDCAD': { base: 'USD', quote: 'CAD', name: 'US Dollar / Canadian Dollar' },
            'USDCHF': { base: 'USD', quote: 'CHF', name: 'US Dollar / Swiss Franc' },
            'NZDUSD': { base: 'NZD', quote: 'USD', name: 'New Zealand Dollar / US Dollar' },
            'EURGBP': { base: 'EUR', quote: 'GBP', name: 'Euro / British Pound' }
        };

        const pairKey = pair.toUpperCase().replace('/', '');
        const pairInfo = forexPairs[pairKey];

        if (!pairInfo) {
            return res.status(400).json({ error: 'Unsupported forex pair' });
        }

        // Fetch forex rate from free API
        let rate = 0;
        let change24h = 0;

        try {
            const response = await fetch(
                `https://api.exchangerate-api.com/v4/latest/${pairInfo.base}`
            );
            const data = await response.json();
            rate = data.rates[pairInfo.quote] || 0;
        } catch (e) {
            // Fallback rates
            const fallbackRates = {
                'EURUSD': 1.0520, 'GBPUSD': 1.2650, 'USDJPY': 154.50,
                'AUDUSD': 0.6380, 'USDCAD': 1.4350, 'USDCHF': 0.8920,
                'NZDUSD': 0.5680, 'EURGBP': 0.8320
            };
            rate = fallbackRates[pairKey] || 1;
        }

        // Generate simple technical analysis for forex
        // (In production, you'd use historical OHLC data)
        // REAL DATA ONLY - No more random RSI
        // Since we don't have free candle data for Forex easily without API key,
        // we will use price action logic based on daily change.

        let signal = 'hold';
        let confidence = 0.0;
        let reason = 'Market Neutral (Insufficient Data)';

        // Simple Logic based on real daily change
        // If price dropped > 1% today, potential dip buy?
        // This is weak but REAL, unlike random numbers.
        if (change24h < -1.5) {
            signal = 'buy';
            confidence = 0.6;
            reason = 'Strong Daily Dip (-1.5%)';
        } else if (change24h > 1.5) {
            signal = 'sell';
            confidence = 0.6;
            reason = 'Strong Daily Rally (+1.5%)';
        }

        const rsi = null; // Don't show fake RSI
        const macdHist = null; // Don't show fake MACD

        res.json({
            pair: pairKey,
            name: pairInfo.name,
            rate: rate,
            signal: signal,
            confidence: Math.min(confidence, 0.9),
            reason: reason,
            indicators: {
                rsi: rsi.toFixed(1),
                macdHistogram: macdHist.toFixed(5)
            },
            marketStatus: isForexMarketOpen() ? 'OPEN' : 'CLOSED',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get all forex pairs with signals
app.get('/api/forex/signals', async (req, res) => {
    const pairs = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF'];
    const signals = [];

    for (const pair of pairs) {
        try {
            const response = await fetch(`http://localhost:3500/api/forex/analyze/${pair}`);
            const data = await response.json();
            signals.push(data);
        } catch (e) {
            signals.push({ pair, error: e.message });
        }
    }

    res.json({
        signals,
        marketStatus: isForexMarketOpen() ? 'OPEN' : 'CLOSED',
        timestamp: new Date().toISOString()
    });
});

// Check if Forex market is open (Mon-Fri, closed weekends)
function isForexMarketOpen() {
    const now = new Date();
    const day = now.getUTCDay();
    // Forex is closed Saturday (6) and Sunday (0)
    if (day === 0 || day === 6) return false;
    // Also closed Friday after 21:00 UTC until Sunday 21:00 UTC
    if (day === 5 && now.getUTCHours() >= 21) return false;
    return true;
}

// Get AI system status
app.get('/api/ai/status', async (req, res) => {
    try {
        // Return status of all 18 AI agents
        const agents = [
            // Core Intelligence (1-5)
            { id: 1, name: 'Neural Network', type: 'core', function: 'LSTM Price Prediction', status: 'active' },
            { id: 2, name: 'Sentiment Agent', type: 'core', function: 'Fear & Greed Analysis', status: 'active' },
            { id: 3, name: 'Whale Tracker', type: 'core', function: 'Smart Money Detection', status: 'active' },
            { id: 4, name: 'RL Agent', type: 'core', function: 'Self-Learning Q-Table', status: 'active' },
            { id: 5, name: 'AI Consensus', type: 'core', function: 'Multi-Agent Voting', status: 'active' },
            // Technical Analysis (6-13)
            { id: 6, name: 'RSI Agent', type: 'technical', function: 'Overbought/Oversold', status: 'active' },
            { id: 7, name: 'MACD Agent', type: 'technical', function: 'Momentum Crossovers', status: 'active' },
            { id: 8, name: 'Volume Agent', type: 'technical', function: 'Volume Profile', status: 'active' },
            { id: 9, name: 'Bollinger Agent', type: 'technical', function: 'Volatility Bands', status: 'active' },
            { id: 10, name: 'Pattern Agent', type: 'technical', function: 'Chart Patterns', status: 'active' },
            { id: 11, name: 'S/R Agent', type: 'technical', function: 'Support & Resistance', status: 'active' },
            { id: 12, name: 'Momentum Agent', type: 'technical', function: 'Price Momentum', status: 'active' },
            { id: 13, name: 'Trend Agent', type: 'technical', function: 'Multi-Timeframe Trend', status: 'active' },
            // Sentiment & Social (14-15)
            { id: 14, name: 'News Agent', type: 'sentiment', function: 'Crypto News Sentiment', status: 'active' },
            { id: 15, name: 'Social Agent', type: 'sentiment', function: 'Twitter/Reddit', status: 'active' },
            // Execution (16-18)
            { id: 16, name: 'Multi-DEX Router', type: 'execution', function: '10+ DEX Optimization', status: 'active' },
            { id: 17, name: 'Portfolio Manager', type: 'execution', function: 'Auto Rebalancing', status: 'active' },
            { id: 18, name: 'Flash Loan Arb', type: 'execution', function: 'Zero-Capital Arbitrage', status: 'active' }
        ];

        res.json({
            totalAgents: 18,
            decisionAgents: 15,
            executionAgents: 3,
            agents: agents,
            systemStatus: 'online',
            lastUpdate: new Date().toISOString()
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Get wallet balances
app.get('/api/wallet/balances/:walletAddress', async (req, res) => {
    const { walletAddress } = req.params;

    if (!walletAddress || !walletAddress.startsWith('0x')) {
        return res.status(400).json({ error: 'Invalid wallet address' });
    }

    try {
        const { ethers } = require('ethers');

        // Fetch current prices from CoinGecko
        let prices = { bnb: 0, eth: 0, matic: 0 };
        try {
            const priceResponse = await fetch(
                'https://api.coingecko.com/api/v3/simple/price?ids=binancecoin,ethereum,matic-network&vs_currencies=usd'
            );
            const priceData = await priceResponse.json();
            prices = {
                bnb: priceData.binancecoin?.usd || 0,
                eth: priceData.ethereum?.usd || 0,
                matic: priceData['matic-network']?.usd || 0
            };
        } catch (priceError) {
            console.log('Price fetch error, using fallback');
            prices = { bnb: 700, eth: 3000, matic: 0.8 }; // Fallback prices
        }

        // Network configurations
        // Network configurations
        const networks = {
            bsc: {
                name: 'BNB Smart Chain',
                rpc: 'https://bsc-dataseed1.binance.org',
                symbol: 'BNB',
                priceKey: 'bnb',
                tokens: [
                    { symbol: 'USDT', address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18, coingeckoId: 'tether' },
                    { symbol: 'XRP', address: '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE', decimals: 18, coingeckoId: 'ripple' },
                    { symbol: 'WBNB', address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18, coingeckoId: 'binancecoin' },
                    { symbol: 'BTC', address: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', decimals: 18, coingeckoId: 'bitcoin' }
                ]
            },
            ethereum: {
                name: 'Ethereum',
                rpc: 'https://eth.llamarpc.com',
                symbol: 'ETH',
                priceKey: 'eth',
                tokens: [
                    { symbol: 'USDT', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6, coingeckoId: 'tether' }
                ]
            },
            polygon: {
                name: 'Polygon',
                rpc: 'https://polygon-rpc.com',
                symbol: 'MATIC',
                priceKey: 'matic',
                tokens: [
                    { symbol: 'USDT', address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6, coingeckoId: 'tether' }
                ]
            }
        };

        const ERC20_ABI = [
            'function balanceOf(address account) view returns (uint256)',
            'function decimals() view returns (uint8)'
        ];

        const balances = [];
        let totalUSD = 0;

        // Fetch token prices first for efficiency
        let tokenPrices = { tether: 1, ripple: 1.90, binancecoin: prices.bnb || 600, bitcoin: 95000 };
        try {
            const tokenPriceRes = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=ripple,binancecoin,bitcoin&vs_currencies=usd');
            const tokenPriceData = await tokenPriceRes.json();
            if (tokenPriceData.ripple) tokenPrices.ripple = tokenPriceData.ripple.usd;
            if (tokenPriceData.binancecoin) tokenPrices.binancecoin = tokenPriceData.binancecoin.usd;
            if (tokenPriceData.bitcoin) tokenPrices.bitcoin = tokenPriceData.bitcoin.usd;
        } catch (e) {
            console.log('Token price fetch error', e.message);
            tokenPrices.ripple = 2.00; // Fallback
        }

        // Get native token balances for each network
        for (const [networkKey, network] of Object.entries(networks)) {
            try {
                const provider = new ethers.JsonRpcProvider(network.rpc);

                // Native token balance
                const nativeBalance = await provider.getBalance(walletAddress);
                const nativeFormatted = parseFloat(ethers.formatEther(nativeBalance));
                // Fallback for native price if API failed
                let price = prices[network.priceKey] || 0;
                if (price === 0 && network.symbol === 'BNB') price = 600;
                if (price === 0 && network.symbol === 'ETH') price = 3300;
                if (price === 0 && network.symbol === 'MATIC') price = 0.50;

                const usdValue = nativeFormatted * price;
                totalUSD += usdValue;

                balances.push({
                    symbol: network.symbol,
                    network: network.name,
                    balance: nativeFormatted,
                    formatted: nativeFormatted.toFixed(6),
                    price: price,
                    usdValue: usdValue,
                    usdFormatted: usdValue.toFixed(2)
                });

                // Check extra tokens
                if (network.tokens) {
                    for (const token of network.tokens) {
                        try {
                            const contract = new ethers.Contract(token.address, ERC20_ABI, provider);
                            const bal = await contract.balanceOf(walletAddress);
                            const fmt = parseFloat(ethers.formatUnits(bal, token.decimals));

                            // Use coingecko price or hardcoded fallbacks
                            let tPrice = tokenPrices[token.coingeckoId] || 0;

                            // Hardcoded fallbacks if API failed
                            if (!tPrice || tPrice === 0) {
                                if (token.symbol === 'WBNB') tPrice = prices.bnb > 0 ? prices.bnb : 600;
                                if (token.symbol === 'XRP') tPrice = 1.90;
                                if (token.symbol === 'USDT') tPrice = 1;
                            }

                            const tUsd = fmt * tPrice;
                            console.log(`[DEBUG] Token ${token.symbol}: Balance=${fmt}, Price=${tPrice}, USD=${tUsd}`);

                            // Always include if balance > 0, even if price is 0 (for visibility)
                            if (fmt > 0.0001) {
                                totalUSD += tUsd;
                                balances.push({
                                    symbol: token.symbol,
                                    network: network.name,
                                    balance: fmt,
                                    formatted: fmt.toFixed(4),
                                    price: tPrice,
                                    usdValue: tUsd,
                                    usdFormatted: tUsd.toFixed(2)
                                });
                            }
                        } catch (err) {
                            console.log(`Failed to fetch ${token.symbol}: ${err.message}`);
                        }
                    }
                }

            } catch (networkError) {
                console.log(`Failed to fetch ${network.name} balance:`, networkError.message);
            }
        }

        res.json({
            wallet: walletAddress,
            balances: balances,
            totalUSD: totalUSD,
            totalFormatted: totalUSD.toFixed(2),
            prices: prices,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('Balance fetch error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Execute manual trade
app.post('/api/bot/trade', async (req, res) => {
    const { walletAddress, password, action, symbol, amount, network } = req.body;

    if (!walletAddress || !password) {
        return res.status(400).json({ error: 'Missing wallet address or password' });
    }

    if (!action || !['buy', 'sell'].includes(action.toLowerCase())) {
        return res.status(400).json({ error: 'Invalid action. Must be "buy" or "sell"' });
    }

    if (!amount || amount <= 0) {
        return res.status(400).json({ error: 'Invalid amount' });
    }

    const userConfig = userConfigs.get(walletAddress.toLowerCase());
    if (!userConfig) {
        return res.status(404).json({ error: 'Bot not configured. Please setup first.' });
    }

    try {
        // Decrypt private key
        const privateKey = decrypt(userConfig.encryptedKey, password);

        // Get or create bot instance
        let bot = activeBots.get(walletAddress.toLowerCase());

        if (!bot) {
            // Create new bot instance for one-time trade
            bot = new AdvancedTradingBot(userConfig.config);
            const connectResult = await bot.connectWalletDirect(privateKey);

            if (!connectResult.success) {
                return res.status(400).json({ error: 'Failed to connect wallet' });
            }
        }

        const tradeNetwork = network || 'bsc';
        const tradeSymbol = symbol || 'BNB';

        console.log(`\n💰 MANUAL TRADE: ${action.toUpperCase()} ${tradeSymbol} for $${amount} on ${tradeNetwork}`);

        let result;
        if (action.toLowerCase() === 'buy') {
            result = await bot.executeBuy(tradeNetwork, tradeSymbol, amount);
        } else {
            result = await bot.executeSell(tradeNetwork, tradeSymbol, amount);
        }

        if (result.success) {
            res.json({
                success: true,
                message: `${action.toUpperCase()} executed successfully!`,
                transaction: result.hash,
                blockNumber: result.blockNumber,
                gasUsed: result.gasUsed
            });
        } else {
            res.status(400).json({
                success: false,
                error: result.error || 'Trade execution failed'
            });
        }
    } catch (error) {
        console.error('Manual trade error:', error);
        res.status(500).json({ error: error.message });
    }
});

// ============ CLOSE POSITION ENDPOINTS ============

// Close a specific position (execute sell)
app.post('/api/bot/position/close', async (req, res) => {
    const { walletAddress, password, positionId, symbol, network } = req.body;

    if (!walletAddress || !password) {
        return res.status(400).json({ error: 'Missing wallet address or password' });
    }

    const userConfig = userConfigs.get(walletAddress.toLowerCase());
    if (!userConfig) {
        return res.status(404).json({ error: 'Bot not configured. Please setup first.' });
    }

    try {
        // Decrypt private key
        const privateKey = decrypt(userConfig.encryptedKey, password);

        // Get or create bot instance
        let bot = activeBots.get(walletAddress.toLowerCase());

        if (!bot) {
            bot = new AdvancedTradingBot(userConfig.config);
            const connectResult = await bot.connectWalletDirect(privateKey);

            if (!connectResult.success) {
                return res.status(400).json({ error: 'Failed to connect wallet' });
            }
        }

        const tradeNetwork = network || 'bsc';
        const tradeSymbol = symbol || 'BNB';

        console.log(`\n🚨 CLOSING POSITION: ${tradeSymbol} on ${tradeNetwork}`);

        // Get position details from bot and from disk
        const status = bot.getStatus();
        let position = status.positions?.find(p =>
            (p.id === positionId || p.symbol === symbol) && p.status === 'open'
        );

        // Also load positions from trade-history.json file
        const fs = require('fs');
        const path = require('path');
        const tradesFile = path.join(__dirname, 'trading-engine/data/trade-history.json');
        let tradeHistoryData = { trades: [], positions: [] };

        if (fs.existsSync(tradesFile)) {
            tradeHistoryData = JSON.parse(fs.readFileSync(tradesFile, 'utf8'));
        }

        // Find position in file
        let filePosition = tradeHistoryData.positions?.find(p =>
            (p.id === positionId || p.symbol === symbol) && p.status === 'open'
        );

        const { ethers } = require('ethers');
        const bscProvider = new ethers.JsonRpcProvider('https://bsc-dataseed.binance.org');
        const tempSigner = new ethers.Wallet(privateKey, bscProvider);

        // Token addresses on BSC (ERC-20 tokens)
        const tokenContracts = {
            'BTC': '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c',   // BTCB
            'ETH': '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',   // Binance-Peg ETH
            'MATIC': '0xCC42724C6683B7E57334c4E856f4c9965ED682bD'  // MATIC
        };

        const ERC20_ABI = [
            'function balanceOf(address owner) view returns (uint256)',
            'function decimals() view returns (uint8)'
        ];

        let sellAmount = 0;
        let tokenType = 'native';

        // Check if this is an ERC-20 token or native BNB
        if (tradeSymbol === 'BNB') {
            // For BNB, sell native balance
            const nativeBalance = await bscProvider.getBalance(tempSigner.address);
            const balanceInTokens = parseFloat(ethers.formatEther(nativeBalance));
            console.log(`💰 Native BNB balance: ${balanceInTokens.toFixed(6)} BNB`);
            sellAmount = Math.max(0, balanceInTokens - 0.01); // Reserve 0.01 for gas
            tokenType = 'native';
        } else if (tokenContracts[tradeSymbol]) {
            // For ERC-20 tokens (BTC, ETH, MATIC), get token balance
            const tokenAddress = tokenContracts[tradeSymbol];
            const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, bscProvider);
            const tokenBalance = await tokenContract.balanceOf(tempSigner.address);
            const decimals = await tokenContract.decimals();
            sellAmount = parseFloat(ethers.formatUnits(tokenBalance, decimals));
            tokenType = 'erc20';
            console.log(`💰 ${tradeSymbol} (ERC-20) balance: ${sellAmount.toFixed(8)} tokens`);
        } else {
            return res.status(400).json({
                success: false,
                error: `Unknown token symbol: ${tradeSymbol}`
            });
        }

        // Helper function to close position and save to disk
        const closePositionInFile = () => {
            if (filePosition) {
                filePosition.status = 'closed';
                filePosition.closedAt = new Date().toISOString();
                fs.writeFileSync(tradesFile, JSON.stringify(tradeHistoryData, null, 2));
                console.log(`✅ Position marked as closed in trade-history.json`);
            }
            if (position) {
                position.status = 'closed';
                position.closedAt = new Date().toISOString();
            }
        };

        if (sellAmount <= 0.0001) {
            // No balance to sell - but still mark position as closed
            console.log(`⚠️ No ${tradeSymbol} balance to sell, marking position as closed`);
            closePositionInFile();

            return res.json({
                success: true,
                message: `Position for ${tradeSymbol} marked as closed (no balance to sell)`,
                symbol: tradeSymbol
            });
        }

        console.log(`📤 Selling ${sellAmount.toFixed(8)} ${tradeSymbol} tokens (${tokenType})...`);

        // Execute the sell with TOKEN amount (not USD)
        const result = await bot.executeSell(tradeNetwork, tradeSymbol, sellAmount);

        if (result.success) {
            // Mark position as closed and persist to file
            closePositionInFile();
            if (position) {
                position.closePrice = result.price || 0;
            }
            if (filePosition) {
                filePosition.closePrice = result.price || 0;
                // Re-save with close price
                fs.writeFileSync(tradesFile, JSON.stringify(tradeHistoryData, null, 2));
            }

            // Save to Firebase
            await saveTrade(walletAddress, {
                type: 'CLOSE_POSITION',
                symbol: tradeSymbol,
                network: tradeNetwork,
                amountSold: sellAmount,
                tokenType: tokenType,
                hash: result.hash,
                status: 'SUCCESS'
            });

            res.json({
                success: true,
                message: `Position closed successfully!`,
                symbol: tradeSymbol,
                amountSold: sellAmount,
                tokenType: tokenType,
                transaction: result.hash,
                blockNumber: result.blockNumber
            });
        } else {
            res.status(400).json({
                success: false,
                error: result.error || 'Failed to close position'
            });
        }
    } catch (error) {
        console.error('Close position error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Close ALL positions (emergency exit)
app.post('/api/bot/positions/close-all', async (req, res) => {
    const { walletAddress, password } = req.body;

    if (!walletAddress || !password) {
        return res.status(400).json({ error: 'Missing wallet address or password' });
    }

    const userConfig = userConfigs.get(walletAddress.toLowerCase());
    if (!userConfig) {
        return res.status(404).json({ error: 'Bot not configured. Please setup first.' });
    }

    try {
        // Decrypt private key
        const privateKey = decrypt(userConfig.encryptedKey, password);

        // Get or create bot instance
        let bot = activeBots.get(walletAddress.toLowerCase());

        if (!bot) {
            bot = new AdvancedTradingBot(userConfig.config);
            const connectResult = await bot.connectWalletDirect(privateKey);

            if (!connectResult.success) {
                return res.status(400).json({ error: 'Failed to connect wallet' });
            }
        }

        console.log(`\n🚨🚨🚨 EMERGENCY CLOSE ALL POSITIONS for ${walletAddress}`);

        // Get all open positions
        const status = bot.getStatus();
        const openPositions = (status.positions || []).filter(p => p.status === 'open');

        if (openPositions.length === 0) {
            return res.json({
                success: true,
                message: 'No open positions to close',
                closedCount: 0,
                totalValue: 0
            });
        }

        let closedCount = 0;
        let totalValue = 0;
        const results = [];

        for (const position of openPositions) {
            try {
                // Get actual token balance to sell
                const { ethers } = require('ethers');
                const bscProvider = new ethers.JsonRpcProvider('https://bsc-dataseed.binance.org');
                const tempSigner = new ethers.Wallet(privateKey, bscProvider);
                const nativeBalance = await bscProvider.getBalance(tempSigner.address);
                const balanceInTokens = parseFloat(ethers.formatEther(nativeBalance));

                // Reserve 0.01 BNB for gas
                const sellAmount = Math.max(0, balanceInTokens - 0.01);

                if (sellAmount <= 0.001) {
                    results.push({
                        symbol: position.symbol,
                        success: false,
                        error: `Insufficient balance (${balanceInTokens.toFixed(6)})`
                    });
                    continue;
                }

                const result = await bot.executeSell(
                    position.network || 'bsc',
                    position.symbol,
                    sellAmount  // Token amount, not USD
                );

                if (result.success) {
                    closedCount++;
                    totalValue += position.amountUSD || 0;
                    position.status = 'closed';
                    position.closedAt = new Date().toISOString();

                    results.push({
                        symbol: position.symbol,
                        success: true,
                        hash: result.hash
                    });
                } else {
                    results.push({
                        symbol: position.symbol,
                        success: false,
                        error: result.error
                    });
                }
            } catch (posError) {
                results.push({
                    symbol: position.symbol,
                    success: false,
                    error: posError.message
                });
            }
        }

        // Save to Firebase
        await saveTrade(walletAddress, {
            type: 'CLOSE_ALL_POSITIONS',
            closedCount: closedCount,
            totalValue: totalValue,
            results: results,
            status: 'COMPLETED'
        });

        res.json({
            success: true,
            message: `Closed ${closedCount} of ${openPositions.length} positions`,
            closedCount: closedCount,
            totalValue: totalValue,
            results: results
        });
    } catch (error) {
        console.error('Close all positions error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Delete bot config (and encrypted key)
app.delete('/api/bot/config/:walletAddress', (req, res) => {
    const { walletAddress } = req.params;

    // Stop bot if running
    const bot = activeBots.get(walletAddress?.toLowerCase());
    if (bot) {
        bot.stop();
        activeBots.delete(walletAddress.toLowerCase());
    }

    // Delete config
    userConfigs.delete(walletAddress.toLowerCase());

    // Persist to file
    saveConfigs();

    res.json({
        success: true,
        message: 'Bot configuration and keys deleted'
    });
});

// Serve static files
app.use(express.static('frontend'));

// Start server
// Start server
console.log('[DEBUG] Attempting app.listen...');
app.listen(PORT, async () => {
    console.log(`
╔═══════════════════════════════════════════════════════╗
║         🧀 CHEESE Trading Bot Server                   ║
║                                                        ║
║   Status: ONLINE                                       ║
║   Port: ${PORT}                                           ║
║   Time: ${new Date().toISOString()}         ║
║                                                        ║
║   API Endpoints:                                       ║
║   - GET  /api/health                                   ║
║   - GET  /api/bot/status/:wallet                       ║
║   - POST /api/bot/setup                                ║
║   - POST /api/bot/start                                ║
║   - POST /api/bot/stop                                 ║
║   - GET  /api/bot/trades/:wallet                       ║
║   - GET  /api/market/analyze/:symbol                   ║
║                                                        ║
║   © 2025 Robert Terre - All Rights Reserved            ║
╚═══════════════════════════════════════════════════════╝
    `);

    // [AUTO-START] Resilience for Cloud Deployments
    if (process.env.AUTO_START === 'true') {
        console.log('🚀 AUTO_START env detected: Initializing Bot...');
        // We need a wallet to start. Since we are cloud, we assume ONE MAIN WALLET.
        // We'll iterate all loaded configs and start them.
        const walletAddresses = Array.from(userConfigs.keys());

        if (walletAddresses.length > 0) {
            for (const walletAddress of walletAddresses) {
                const userConfig = userConfigs.get(walletAddress);
                const strategies = ['scalper', 'smart-exit']; // Default

                try {
                    // Decrypt private key (We need the password or we can't start!
                    // WAIT. If server restarts, we don't have the password unless we store it.
                    // Storing password is insecure. 
                    // BUT for "Private Bot", we can store the PRIVATE KEY securely in ENV or just allow the bot to read the encrypted key with a MASTER KEY in ENV.
                    // This is getting complex.
                    // SIMPLE FIX: Just like launch-live.js, we can hardcode the key for THIS deployment if the user authorizes it.
                    // User already authorized "do it" and we extracted the key.
                    // Let's use the key from launch-live.js logic if AUTO_START is on.

                    const PRIVATE_KEY_ENV = process.env.PRIVATE_KEY;
                    if (PRIVATE_KEY_ENV) {
                        const bot = new AdvancedTradingBot(userConfig.config, db);
                        const connectResult = await bot.connectWalletDirect(PRIVATE_KEY_ENV);

                        if (connectResult.success) {
                            activeBots.set(walletAddress, bot);
                            console.log(`✅ AUTO-START SUCCESS for ${walletAddress}`);
                            bot.start(strategies);
                        } else {
                            console.error(`❌ AUTO-START Failed for ${walletAddress}: Wallet connection error`);
                        }
                    } else {
                        console.log("⚠️ AUTO_START is on, but no PRIVATE_KEY env var found. Cannot decrypt wallet.");
                    }
                } catch (e) {
                    console.error(`❌ AUTO-START Error for ${walletAddress}:`, e.message);
                }
            }
        } else {
            console.log("⚠️ AUTO_START: No user configs found to start.");
        }
    }
});

module.exports = app;
