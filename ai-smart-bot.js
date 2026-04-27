/**
 * 🧠 AI-POWERED SMART TRADING BOT
 * 
 * SELF-LEARNING CAPABILITIES:
 * - Q-Learning RL Agent (learns from every trade)
 * - 9 Profit-Focused AI Agents (vote on decisions)
 * - Neural Price Prediction (LSTM)
 * - Trade Result Feedback Loop (gets smarter over time)
 * 
 * The bot saves its learned knowledge to disk and improves with each trade!
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');
const MasterAIController = require('./trading-engine/ai/master-controller');
const fs = require('fs');
const path = require('path');

// === BLOCKCHAIN CONFIG ===
const WALLET_KEY = config.WALLET_KEY;
const RPC_URLS = config.RPC_URLS;
const provider = new ethers.JsonRpcProvider(RPC_URLS[Math.floor(Math.random() * RPC_URLS.length)]);
const wallet = new ethers.Wallet(WALLET_KEY, provider);

// === TRADING CONFIG ===
const TRADE_SIZE_USD = config.TRADE_SIZE_USD;
const TAKE_PROFIT_PERCENT = config.TAKE_PROFIT_PERCENT;
const STOP_LOSS_PERCENT = config.STOP_LOSS_PERCENT;
const CHECK_INTERVAL = config.CHECK_INTERVAL_MS;
const MAX_GAS_USD = config.MAX_GAS_USD;
const MIN_PROFIT_USD = config.MIN_PROFIT_USD;

// === AI CONFIG ===
const AI_CONFIDENCE_THRESHOLD = 0.65;  // Only trade when AI is 65%+ confident
const USE_AI_FOR_EXITS = true;         // Let AI override fixed TP/SL
const TRAILING_STOP_TRIGGER = 1.0;     // Start trailing after +1%
const TRAILING_STOP_DISTANCE = 0.5;    // Exit if drops 0.5% from high

// === CONTRACTS ===
const PANCAKE_ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const USDT = '0x55d398326f99059fF775485246999027B3197955';

const TOKENS = {
    WBNB: { addr: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18 },
    ETH: { addr: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8', decimals: 18 },
    BTCB: { addr: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', decimals: 18 },
    CAKE: { addr: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82', decimals: 18 },
    XRP: { addr: '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE', decimals: 18 },
    DOGE: { addr: '0xbA2aE424d960c26247Dd6c32edC70B295c744C43', decimals: 8 },
    DOT: { addr: '0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402', decimals: 18 },
    LINK: { addr: '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD', decimals: 18 },
    LTC: { addr: '0x4338665CBB7B2485A8855A139b75D5e34AB0DB94', decimals: 18 },
    MATIC: { addr: '0xCC42724C6683B7E57334c4E856f4c9965ED682bD', decimals: 18 },
    UNI: { addr: '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1', decimals: 18 },
    FIL: { addr: '0x0D8Ce2A99Bb6e3B7Db580eD848240e4a0F9aE153', decimals: 18 }
};

const ROUTER_ABI = [
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)'
];

const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function allowance(address owner, address spender) view returns (uint256)'
];

// === STATE ===
let positions = {};
let isExecuting = false;
let priceHistory = {};
let tradeHistory = [];
let aiController = null;

// === SELF-LEARNING STATE ===
let learningData = {
    totalTrades: 0,
    winningTrades: 0,
    totalProfit: 0,
    learnedPatterns: {},
    qTable: {},
    lastUpdated: null
};

const LEARNING_FILE = path.join(__dirname, 'trading-engine/data/ai-learning.json');

// ============================================================
// SELF-LEARNING SYSTEM
// ============================================================

function loadLearning() {
    try {
        if (fs.existsSync(LEARNING_FILE)) {
            const data = JSON.parse(fs.readFileSync(LEARNING_FILE, 'utf8'));
            learningData = { ...learningData, ...data };
            console.log(`📚 Loaded learning data: ${learningData.totalTrades} trades, ${(learningData.winningTrades / learningData.totalTrades * 100 || 0).toFixed(1)}% win rate`);
        } else {
            console.log('🆕 Starting fresh learning database');
        }
    } catch (e) {
        console.log('Starting with fresh learning data');
    }
}

function saveLearning() {
    try {
        const dir = path.dirname(LEARNING_FILE);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        learningData.lastUpdated = new Date().toISOString();
        fs.writeFileSync(LEARNING_FILE, JSON.stringify(learningData, null, 2));
    } catch (e) {
        console.error('Failed to save learning:', e.message);
    }
}

// Get state representation for Q-Learning
function getMarketState(tokenSymbol, price, priceChange, rsi) {
    const priceState = priceChange > 2 ? 'strong_up' :
        priceChange > 0.5 ? 'up' :
            priceChange > -0.5 ? 'neutral' :
                priceChange > -2 ? 'down' : 'strong_down';

    const rsiState = rsi > 70 ? 'overbought' :
        rsi > 55 ? 'bullish' :
            rsi > 45 ? 'neutral' :
                rsi > 30 ? 'bearish' : 'oversold';

    return `${tokenSymbol}_${priceState}_${rsiState}`;
}

// Q-Learning: Get best action for state
function getQValue(state, action) {
    if (!learningData.qTable[state]) {
        learningData.qTable[state] = { buy: 0, hold: 0, sell: 0 };
    }
    return learningData.qTable[state][action] || 0;
}

// Q-Learning: Choose action (with exploration)
function chooseAction(state, aiConfidence = 0.5) {
    const explorationRate = Math.max(0.05, 0.3 - (learningData.totalTrades * 0.001));

    // Exploration: try random action sometimes
    if (Math.random() < explorationRate) {
        const actions = ['buy', 'hold', 'sell'];
        return actions[Math.floor(Math.random() * actions.length)];
    }

    // Exploitation: use learned Q-values
    const buyQ = getQValue(state, 'buy');
    const holdQ = getQValue(state, 'hold');
    const sellQ = getQValue(state, 'sell');

    if (buyQ >= holdQ && buyQ >= sellQ) return 'buy';
    if (sellQ >= holdQ && sellQ >= buyQ) return 'sell';
    return 'hold';
}

// Q-Learning: Update Q-value after trade result
function learn(prevState, action, reward, newState) {
    const learningRate = 0.1;
    const discountFactor = 0.95;

    const currentQ = getQValue(prevState, action);
    const maxNextQ = Math.max(
        getQValue(newState, 'buy'),
        getQValue(newState, 'hold'),
        getQValue(newState, 'sell')
    );

    // Q-Learning update formula
    const newQ = currentQ + learningRate * (reward + discountFactor * maxNextQ - currentQ);

    if (!learningData.qTable[prevState]) {
        learningData.qTable[prevState] = { buy: 0, hold: 0, sell: 0 };
    }
    learningData.qTable[prevState][action] = newQ;

    console.log(`🧠 LEARNED: ${prevState} + ${action} → Q=${newQ.toFixed(3)} (reward: ${reward.toFixed(2)})`);
    saveLearning();
}

// Calculate reward from trade result
function calculateReward(profitPercent, holdTime) {
    let reward = profitPercent * 10;  // Main reward: profit

    // Bonus for quick profitable trades (scalping efficiency)
    if (profitPercent > 0 && holdTime < 30) {
        reward += 2;
    }

    // Penalty for holding losers too long
    if (profitPercent < 0 && holdTime > 60) {
        reward -= 3;
    }

    return reward;
}

// ============================================================
// AI DECISION MAKING
// ============================================================

async function getAIDecision(tokenSymbol, price) {
    if (!aiController) return { signal: 'hold', confidence: 0.5, rsi: 50 };

    // Build price history
    if (!priceHistory[tokenSymbol]) {
        priceHistory[tokenSymbol] = [];
    }
    priceHistory[tokenSymbol].push(price);
    if (priceHistory[tokenSymbol].length > 50) {
        priceHistory[tokenSymbol].shift();
    }

    const prices = priceHistory[tokenSymbol];
    if (prices.length < 15) {
        return { signal: 'hold', confidence: 0.5, rsi: 50, reason: 'Gathering data...' };
    }

    // Get change
    const change24h = prices.length > 1 ?
        ((price - prices[0]) / prices[0]) * 100 : 0;

    try {
        // Get unified decision from 9 AI agents
        const decision = await aiController.getUnifiedDecision(tokenSymbol, {
            price,
            change24h
        });

        // Get Q-Learning recommendation
        const state = getMarketState(tokenSymbol, price, change24h, decision.rsi);
        const qAction = chooseAction(state, decision.confidence);

        // Combine AI voting + Q-Learning
        let finalSignal = decision.signal;
        let finalConfidence = decision.confidence;

        // If Q-Learning strongly disagrees, adjust
        const qBuyValue = getQValue(state, 'buy');
        const qSellValue = getQValue(state, 'sell');

        if (qBuyValue > 5 && decision.signal !== 'sell') {
            finalSignal = 'buy';
            finalConfidence = Math.min(0.95, finalConfidence + 0.1);
        } else if (qSellValue > 5 && decision.signal !== 'buy') {
            finalSignal = 'sell';
            finalConfidence = Math.min(0.95, finalConfidence + 0.1);
        }

        return {
            signal: finalSignal,
            confidence: finalConfidence,
            rsi: decision.rsi,
            consensus: decision.consensus,
            qAction,
            state,
            reason: `AI: ${decision.consensus?.buy || 0}B/${decision.consensus?.sell || 0}S | Q: ${qAction}`
        };
    } catch (e) {
        console.error('AI error:', e.message);
        return { signal: 'hold', confidence: 0.5, rsi: 50 };
    }
}

// ============================================================
// SMART TOKEN SELECTION
// ============================================================

async function selectBestToken() {
    const candidates = [];

    for (const tokenSymbol of Object.keys(TOKENS)) {
        const price = await getPrice(tokenSymbol);
        if (!price) continue;

        const decision = await getAIDecision(tokenSymbol, price);

        if (decision.signal === 'buy' && decision.confidence >= AI_CONFIDENCE_THRESHOLD) {
            candidates.push({
                token: tokenSymbol,
                price,
                confidence: decision.confidence,
                reason: decision.reason
            });
        }
    }

    // Sort by confidence
    candidates.sort((a, b) => b.confidence - a.confidence);

    if (candidates.length > 0) {
        console.log(`🎯 AI selected: ${candidates[0].token} (${(candidates[0].confidence * 100).toFixed(0)}% confident)`);
        return candidates[0];
    }

    return null;
}

// ============================================================
// BLOCKCHAIN FUNCTIONS
// ============================================================

async function getCurrentGasCost() {
    try {
        const feeData = await provider.getFeeData();
        const gasPrice = feeData.gasPrice;
        const swapGas = 300000n;
        const gasCostBNB = parseFloat(ethers.formatUnits(gasPrice * swapGas, 18));
        const bnbPrice = 839;
        return gasCostBNB * bnbPrice;
    } catch (err) {
        return 0.02;
    }
}

async function getPrice(tokenSymbol) {
    try {
        const token = TOKENS[tokenSymbol];
        if (!token) return null;

        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, provider);
        const path = [USDT, token.addr];
        const amountIn = ethers.parseUnits('100', 18);
        const amounts = await router.getAmountsOut(amountIn, path);
        const tokenAmount = parseFloat(ethers.formatUnits(amounts[1], token.decimals));

        if (tokenAmount < 0.0000001) return null;
        return 100 / tokenAmount;
    } catch (err) {
        return null;
    }
}

async function getUSDTBalance() {
    const usdtContract = new ethers.Contract(USDT, ERC20_ABI, provider);
    const balance = await usdtContract.balanceOf(wallet.address);
    return parseFloat(ethers.formatUnits(balance, 18));
}

async function getTokenBalance(tokenSymbol) {
    const token = TOKENS[tokenSymbol];
    if (!token) return 0;
    const tokenContract = new ethers.Contract(token.addr, ERC20_ABI, provider);
    const balance = await tokenContract.balanceOf(wallet.address);
    return parseFloat(ethers.formatUnits(balance, token.decimals));
}

async function buyToken(tokenSymbol, aiDecision) {
    const token = TOKENS[tokenSymbol];
    if (!token) return false;

    try {
        const gasCost = await getCurrentGasCost();
        if (gasCost > MAX_GAS_USD) {
            console.log(`   ⚠️ Gas too high: $${gasCost.toFixed(3)}`);
            return false;
        }

        const currentPrice = await getPrice(tokenSymbol);
        if (!currentPrice) return false;

        const usdtBalance = await getUSDTBalance();
        if (usdtBalance < TRADE_SIZE_USD + 5) {
            console.log(`   ❌ Insufficient USDT: $${usdtBalance.toFixed(2)}`);
            return false;
        }

        // Approve and swap
        const usdtContract = new ethers.Contract(USDT, ERC20_ABI, wallet);
        const allowance = await usdtContract.allowance(wallet.address, PANCAKE_ROUTER);
        const requiredAmount = ethers.parseUnits(TRADE_SIZE_USD.toString(), 18);

        if (allowance < requiredAmount) {
            console.log('   Approving USDT...');
            const approveTx = await usdtContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await approveTx.wait();
        }

        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const swapPath = [USDT, token.addr];
        const amountIn = ethers.parseUnits(TRADE_SIZE_USD.toString(), 18);
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

        const expectedAmounts = await router.getAmountsOut(amountIn, swapPath);
        const minOut = (expectedAmounts[1] * 98n) / 100n;

        console.log(`   🔄 AI BUY ${tokenSymbol} (${(aiDecision?.confidence * 100 || 0).toFixed(0)}% confidence)...`);
        const swapTx = await router.swapExactTokensForTokens(amountIn, minOut, swapPath, wallet.address, deadline, { gasLimit: 300000 });
        await swapTx.wait();

        console.log(`   ✅ BUY ${tokenSymbol}: ${swapTx.hash.substring(0, 20)}...`);

        // Record position with AI state for learning
        positions[tokenSymbol] = {
            entryPrice: currentPrice,
            size: TRADE_SIZE_USD,
            openedAt: Date.now(),
            aiState: aiDecision?.state || 'unknown',
            aiAction: 'buy',
            highPrice: currentPrice
        };

        return true;
    } catch (err) {
        console.error(`   ❌ BUY ${tokenSymbol} FAILED:`, err.message.substring(0, 50));
        return false;
    }
}

async function sellToken(tokenSymbol, reason = 'manual') {
    const token = TOKENS[tokenSymbol];
    if (!token) return false;

    try {
        const balance = await getTokenBalance(tokenSymbol);
        if (balance < 0.0001) {
            console.log(`   ❌ No ${tokenSymbol} to sell`);
            return false;
        }

        const tokenContract = new ethers.Contract(token.addr, ERC20_ABI, wallet);
        const amount = ethers.parseUnits(balance.toString(), token.decimals);
        const allowance = await tokenContract.allowance(wallet.address, PANCAKE_ROUTER);

        if (allowance < amount) {
            console.log(`   Approving ${tokenSymbol}...`);
            const approveTx = await tokenContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await approveTx.wait();
        }

        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const swapPath = [token.addr, USDT];
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

        const expectedAmounts = await router.getAmountsOut(amount, swapPath);
        const minOut = (expectedAmounts[1] * 98n) / 100n;

        console.log(`   🔄 Selling ${tokenSymbol} (${reason})...`);
        const swapTx = await router.swapExactTokensForTokens(amount, minOut, swapPath, wallet.address, deadline, { gasLimit: 300000 });
        await swapTx.wait();

        // Calculate profit and LEARN from it
        const pos = positions[tokenSymbol];
        if (pos) {
            const currentPrice = await getPrice(tokenSymbol);
            const profitPercent = ((currentPrice - pos.entryPrice) / pos.entryPrice) * 100;
            const holdTime = (Date.now() - pos.openedAt) / 60000;
            const reward = calculateReward(profitPercent, holdTime);

            // Get current state for learning
            const aiDecision = await getAIDecision(tokenSymbol, currentPrice);
            const newState = aiDecision.state || 'unknown';

            // Q-LEARNING: Update based on trade result!
            learn(pos.aiState, pos.aiAction, reward, newState);

            // Update stats
            learningData.totalTrades++;
            if (profitPercent > 0) {
                learningData.winningTrades++;
            }
            learningData.totalProfit += profitPercent * pos.size / 100;
            saveLearning();

            console.log(`   💰 P/L: ${profitPercent >= 0 ? '+' : ''}${profitPercent.toFixed(2)}% | Win rate: ${(learningData.winningTrades / learningData.totalTrades * 100).toFixed(1)}%`);
        }

        console.log(`   ✅ SELL ${tokenSymbol}: ${swapTx.hash.substring(0, 20)}...`);
        delete positions[tokenSymbol];

        return true;
    } catch (err) {
        console.error(`   ❌ SELL ${tokenSymbol} FAILED:`, err.message.substring(0, 50));
        return false;
    }
}

// ============================================================
// MAIN LOOP
// ============================================================

async function checkAllPositions() {
    if (isExecuting) {
        console.log('⏳ Still executing previous check...');
        return;
    }
    isExecuting = true;

    try {
        console.log(`\n${'='.repeat(60)}`);
        console.log(`🧠 ${new Date().toLocaleTimeString()} | AI-POWERED SCANNER | Trades: ${learningData.totalTrades} | Win: ${(learningData.winningTrades / learningData.totalTrades * 100 || 0).toFixed(0)}%`);

        const usdtBalance = await getUSDTBalance();
        console.log(`💵 USDT: $${usdtBalance.toFixed(2)}`);

        // Check existing positions with AI
        for (const tokenSymbol of Object.keys(TOKENS)) {
            const price = await getPrice(tokenSymbol);
            if (!price) continue;

            const balance = await getTokenBalance(tokenSymbol);
            const hasPosition = balance > 0.0001;

            if (hasPosition) {
                if (!positions[tokenSymbol]) {
                    positions[tokenSymbol] = {
                        entryPrice: price,
                        size: balance * price,
                        openedAt: Date.now(),
                        aiState: 'unknown',
                        aiAction: 'hold',
                        highPrice: price
                    };
                }

                const pos = positions[tokenSymbol];
                const priceChange = ((price - pos.entryPrice) / pos.entryPrice) * 100;
                const holdTime = (Date.now() - pos.openedAt) / 60000;

                // Track highest price for trailing stop
                if (price > pos.highPrice) {
                    pos.highPrice = price;
                }

                // Get AI decision for exit
                const aiDecision = await getAIDecision(tokenSymbol, price);

                console.log(`📊 ${tokenSymbol}: $${price.toFixed(2)} | ${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}% | AI: ${aiDecision.signal} (${(aiDecision.confidence * 100).toFixed(0)}%)`);

                // SMART EXIT LOGIC
                let shouldSell = false;
                let sellReason = '';

                // 1. Standard take profit
                if (priceChange >= TAKE_PROFIT_PERCENT) {
                    shouldSell = true;
                    sellReason = `TP +${priceChange.toFixed(2)}%`;
                }

                // 2. Stop loss
                if (priceChange <= STOP_LOSS_PERCENT) {
                    shouldSell = true;
                    sellReason = `SL ${priceChange.toFixed(2)}%`;
                }

                // 3. Trailing stop (after trigger)
                if (priceChange >= TRAILING_STOP_TRIGGER) {
                    const drawdown = ((pos.highPrice - price) / pos.highPrice) * 100;
                    if (drawdown >= TRAILING_STOP_DISTANCE) {
                        shouldSell = true;
                        sellReason = `Trailing (high: +${((pos.highPrice - pos.entryPrice) / pos.entryPrice * 100).toFixed(1)}%)`;
                    }
                }

                // 4. AI says sell with high confidence
                if (USE_AI_FOR_EXITS && aiDecision.signal === 'sell' && aiDecision.confidence > 0.75) {
                    shouldSell = true;
                    sellReason = `AI SELL (${(aiDecision.confidence * 100).toFixed(0)}%)`;
                }

                if (shouldSell) {
                    console.log(`🎯 ${sellReason}`);
                    await sellToken(tokenSymbol, sellReason);
                }
            }
        }

        // Check for new entry opportunities
        const activePositions = Object.keys(positions).length;
        if (activePositions < 3 && usdtBalance >= TRADE_SIZE_USD + 10) {
            console.log('🔍 Scanning for AI buy signals...');
            const bestToken = await selectBestToken();

            if (bestToken) {
                await buyToken(bestToken.token, {
                    confidence: bestToken.confidence,
                    state: getMarketState(bestToken.token, bestToken.price, 0, 50)
                });
            } else {
                console.log('   No strong AI buy signals');
            }
        }

    } catch (err) {
        console.error('Check error:', err.message);
    }

    isExecuting = false;
}

// === MAIN ===
(async () => {
    console.log('🧠 AI-POWERED SMART TRADING BOT');
    console.log('================================');
    console.log(`📍 Wallet: ${wallet.address}`);
    console.log(`💰 Trade size: $${TRADE_SIZE_USD}`);
    console.log(`🎯 Take profit: +${TAKE_PROFIT_PERCENT}% | Trailing: +${TRAILING_STOP_TRIGGER}%`);
    console.log(`🛑 Stop loss: ${STOP_LOSS_PERCENT}%`);
    console.log(`📊 Tokens: ${Object.keys(TOKENS).length}`);
    console.log(`⏱️ Check interval: ${CHECK_INTERVAL / 1000}s`);
    console.log(`🎓 AI confidence threshold: ${AI_CONFIDENCE_THRESHOLD * 100}%\n`);

    // Load previous learning
    loadLearning();

    // Initialize AI Controller
    try {
        aiController = new MasterAIController();
        console.log('✅ AI Controller initialized with 9 agents\n');
    } catch (e) {
        console.error('⚠️ AI Controller failed:', e.message);
        console.log('Running in basic mode...\n');
    }

    const gasCost = await getCurrentGasCost();
    console.log(`⛽ Current gas cost: $${gasCost.toFixed(4)}`);
    console.log(`📚 Learned states: ${Object.keys(learningData.qTable).length}`);
    console.log(`📈 Total profit: $${learningData.totalProfit.toFixed(2)}\n`);

    await checkAllPositions();
    setInterval(checkAllPositions, CHECK_INTERVAL);
})().catch(err => {
    console.error('FATAL:', err.message);
    process.exit(1);
});
