/**
 * 🚀 ULTRA-SCALP BOT - Q-LEARNING + FAST INDICATORS
 * 
 * ⚡ SPEED-OPTIMIZED FOR SCALPING:
 * - Only 2 fast indicators (RSI + Momentum)
 * - Q-Learning AI that gets SMARTER with each trade
 * - No slow voting - direct logic + ML decisions
 * - Decision time: ~50ms (vs 500ms+ with 9 agents)
 * 
 * 🧠 SELF-LEARNING:
 * - Q-table learns from EVERY trade result
 * - Good trades → reinforce those patterns
 * - Bad trades → avoid similar situations
 * - Gets smarter over time automatically
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');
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

// === SCALPING THRESHOLDS (AGGRESSIVE MODE) ===
const MOMENTUM_BUY_THRESHOLD = 0.8;    // Buy on smaller momentum moves (was 1.5%)
const MOMENTUM_SELL_THRESHOLD = -0.8;  // Sell on smaller dips (was -1.5%)
const RSI_OVERSOLD = 40;               // Buy opportunity expanded (was 35)
const RSI_OVERBOUGHT = 75;             // Allow buying higher (was 65)
const MIN_CONFIDENCE = 0.5;            // Lower bar to act (was 0.6)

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

// === Q-LEARNING BRAIN ===
const LEARNING_FILE = path.join(__dirname, 'trading-engine/data/q-brain.json');

let brain = {
    qTable: {},           // State -> Action -> Q-value
    totalTrades: 0,
    winningTrades: 0,
    totalProfit: 0,
    explorationRate: 0.3, // Start with 30% exploration
    learningRate: 0.15,   // How fast to learn
    discountFactor: 0.9,  // Value future rewards
    lastUpdated: null
};

// ============================================================
// Q-LEARNING CORE (SELF-LEARNING AI)
// ============================================================

function loadBrain() {
    try {
        if (fs.existsSync(LEARNING_FILE)) {
            const data = JSON.parse(fs.readFileSync(LEARNING_FILE, 'utf8'));
            brain = { ...brain, ...data };
            console.log(`🧠 Brain loaded: ${Object.keys(brain.qTable).length} states | ${brain.totalTrades} trades | ${(brain.winningTrades / brain.totalTrades * 100 || 0).toFixed(0)}% win`);
        } else {
            console.log('🆕 Fresh brain - will learn from scratch');
        }
    } catch (e) {
        console.log('Starting with new brain');
    }
}

function saveBrain() {
    try {
        const dir = path.dirname(LEARNING_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        brain.lastUpdated = new Date().toISOString();
        fs.writeFileSync(LEARNING_FILE, JSON.stringify(brain, null, 2));
    } catch (e) { }
}

// Create state representation from market data (now includes trend)
function getState(rsi, momentum, priceChange, trend = 'neutral') {
    const rsiState = rsi < 30 ? 'oversold' : rsi > 70 ? 'overbought' : rsi > 50 ? 'bullish' : 'bearish';
    const momState = momentum > 3 ? 'strong_up' : momentum > 1 ? 'up' : momentum < -3 ? 'strong_down' : momentum < -1 ? 'down' : 'flat';
    // Include trend in state for better learning
    const trendShort = trend.includes('up') ? 'U' : trend.includes('down') ? 'D' : 'N';
    return `${rsiState}_${momState}_${trendShort}`;
}

// Get Q-value for state-action pair
function getQ(state, action) {
    if (!brain.qTable[state]) {
        brain.qTable[state] = { buy: 0, hold: 0, sell: 0 };
    }
    return brain.qTable[state][action] || 0;
}

// Choose best action (with exploration for learning)
function chooseAction(state) {
    // Exploration: try random action to discover new strategies
    if (Math.random() < brain.explorationRate) {
        const actions = ['buy', 'hold', 'sell'];
        const randomAction = actions[Math.floor(Math.random() * actions.length)];
        return { action: randomAction, confidence: 0.5, explored: true };
    }

    // Exploitation: use learned best action
    const buyQ = getQ(state, 'buy');
    const holdQ = getQ(state, 'hold');
    const sellQ = getQ(state, 'sell');

    const maxQ = Math.max(buyQ, holdQ, sellQ);
    const totalQ = Math.abs(buyQ) + Math.abs(holdQ) + Math.abs(sellQ);
    const confidence = totalQ > 0 ? Math.min(0.95, 0.5 + maxQ / (totalQ + 1)) : 0.5;

    if (buyQ >= holdQ && buyQ >= sellQ) return { action: 'buy', confidence, explored: false };
    if (sellQ >= holdQ && sellQ >= buyQ) return { action: 'sell', confidence, explored: false };
    return { action: 'hold', confidence, explored: false };
}

// LEARN from trade result (this is where the magic happens!)
function learn(prevState, action, reward, newState) {
    const currentQ = getQ(prevState, action);
    const maxNextQ = Math.max(getQ(newState, 'buy'), getQ(newState, 'hold'), getQ(newState, 'sell'));

    // Bellman equation: Q(s,a) = Q(s,a) + α * (reward + γ * maxQ(s') - Q(s,a))
    const newQ = currentQ + brain.learningRate * (reward + brain.discountFactor * maxNextQ - currentQ);

    if (!brain.qTable[prevState]) brain.qTable[prevState] = { buy: 0, hold: 0, sell: 0 };
    brain.qTable[prevState][action] = newQ;

    // Decay exploration as we learn more
    brain.explorationRate = Math.max(0.05, brain.explorationRate * 0.995);

    console.log(`🧠 LEARNED: [${prevState}] + ${action} = Q:${newQ.toFixed(2)} (reward: ${reward >= 0 ? '+' : ''}${reward.toFixed(1)})`);
    saveBrain();
}

// Calculate reward from trade outcome
function calculateReward(profitPercent, holdTimeMinutes) {
    let reward = profitPercent * 10; // Main signal: profit

    // Bonus for quick profitable scalps
    if (profitPercent > 0 && holdTimeMinutes < 10) reward += 3;
    if (profitPercent > 0 && holdTimeMinutes < 30) reward += 1;

    // Extra penalty for holding losers too long
    if (profitPercent < 0 && holdTimeMinutes > 60) reward -= 2;

    return reward;
}

// ============================================================
// FAST INDICATORS (RSI + MOMENTUM only)
// ============================================================

function calculateRSI(prices, period = 14) {
    if (prices.length < period + 1) return 50;

    let gains = 0, losses = 0;
    for (let i = prices.length - period; i < prices.length; i++) {
        const change = prices[i] - prices[i - 1];
        if (change > 0) gains += change;
        else losses += Math.abs(change);
    }

    const avgGain = gains / period;
    const avgLoss = losses / period;
    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
}

function calculateMomentum(prices, period = 5) {
    if (prices.length < period + 1) return 0;
    const current = prices[prices.length - 1];
    const past = prices[prices.length - 1 - period];
    return ((current - past) / past) * 100;
}

// EMA (Exponential Moving Average) - fast trend indicator
function calculateEMA(prices, period) {
    if (prices.length < period) return prices[prices.length - 1] || 0;

    const multiplier = 2 / (period + 1);
    let ema = prices.slice(0, period).reduce((a, b) => a + b, 0) / period;

    for (let i = period; i < prices.length; i++) {
        ema = (prices[i] - ema) * multiplier + ema;
    }
    return ema;
}

// Get trend from EMA crossover (EMA5 vs EMA10)
function getTrend(prices) {
    const ema5 = calculateEMA(prices, 5);
    const ema10 = calculateEMA(prices, 10);
    const currentPrice = prices[prices.length - 1];

    // Price vs EMAs + crossover
    const aboveEMA5 = currentPrice > ema5;
    const aboveEMA10 = currentPrice > ema10;
    const emaCrossUp = ema5 > ema10;

    if (aboveEMA5 && aboveEMA10 && emaCrossUp) return 'strong_up';
    if (aboveEMA5 && emaCrossUp) return 'up';
    if (!aboveEMA5 && !aboveEMA10 && !emaCrossUp) return 'strong_down';
    if (!aboveEMA5 && !emaCrossUp) return 'down';
    return 'neutral';
}

// ============================================================
// FAST DECISION ENGINE
// ============================================================

function makeDecision(tokenSymbol, prices, price, rsi, momentum, priceChange) {
    const startTime = Date.now();

    // Get EMA trend
    const trend = getTrend(prices);

    // Get market state (now includes trend)
    const state = getState(rsi, momentum, priceChange, trend);

    // Ask Q-Learning brain
    const qDecision = chooseAction(state);

    // Combine with fast indicator rules + EMA confirmation
    let finalAction = qDecision.action;
    let confidence = qDecision.confidence;
    let reason = '';

    // RULE OVERRIDES (safety nets)
    if (rsi > RSI_OVERBOUGHT && qDecision.action === 'buy') {
        finalAction = 'hold';
        reason = 'RSI overbought';
    } else if (rsi < RSI_OVERSOLD && qDecision.action === 'sell') {
        finalAction = 'hold';
        reason = 'RSI oversold';

        // MOMENTUM + EMA CONFIRMATION (higher accuracy)
    } else if (momentum > MOMENTUM_BUY_THRESHOLD && rsi < RSI_OVERBOUGHT && trend.includes('up')) {
        finalAction = 'buy';
        confidence = Math.min(0.9, confidence + 0.2);  // Trend confirms = higher confidence
        reason = `Mom+EMA↑ (${trend})`;
    } else if (momentum > MOMENTUM_BUY_THRESHOLD && rsi < RSI_OVERBOUGHT) {
        finalAction = 'buy';
        confidence = Math.max(confidence, 0.65);
        reason = 'Mom↑ (no trend confirm)';
    } else if (momentum < MOMENTUM_SELL_THRESHOLD && trend.includes('down')) {
        finalAction = 'sell';
        confidence = Math.min(0.9, confidence + 0.2);
        reason = `Mom+EMA↓ (${trend})`;
    } else if (momentum < MOMENTUM_SELL_THRESHOLD) {
        finalAction = 'sell';
        reason = 'Weak momentum';
    } else {
        reason = qDecision.explored ? '🎲 Explore' : `Q:${qDecision.action}|${trend}`;
    }

    const decisionTime = Date.now() - startTime;

    return {
        action: finalAction,
        confidence,
        state,
        rsi: rsi.toFixed(0),
        momentum: momentum.toFixed(2),
        trend,
        reason,
        decisionTime
    };
}

// ============================================================
// BLOCKCHAIN FUNCTIONS
// ============================================================

async function getPrice(tokenSymbol) {
    try {
        const token = TOKENS[tokenSymbol];
        if (!token) return null;
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, provider);
        const amounts = await router.getAmountsOut(ethers.parseUnits('100', 18), [USDT, token.addr]);
        const tokenAmount = parseFloat(ethers.formatUnits(amounts[1], token.decimals));
        if (tokenAmount < 0.0000001) return null;
        return 100 / tokenAmount;
    } catch { return null; }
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

async function getCurrentGasCost() {
    try {
        const feeData = await provider.getFeeData();
        const gasCostBNB = parseFloat(ethers.formatUnits(feeData.gasPrice * 300000n, 18));
        return gasCostBNB * 839;
    } catch { return 0.02; }
}

async function buyToken(tokenSymbol, decision) {
    const token = TOKENS[tokenSymbol];
    if (!token) return false;

    try {
        const gasCost = await getCurrentGasCost();

        // PROFIT VS GAS CHECK: Ensure profit > 2x gas cost (buy + sell = 2 txs)
        const expectedProfit = TRADE_SIZE_USD * (TAKE_PROFIT_PERCENT / 100);
        const totalGasCost = gasCost * 2; // Buy + Sell transactions

        if (expectedProfit < totalGasCost * 2) {
            console.log(`   ⛽ Skip: Gas too high ($${totalGasCost.toFixed(3)}) vs profit ($${expectedProfit.toFixed(2)})`);
            return false;
        }

        if (gasCost > MAX_GAS_USD) {
            console.log(`   ⛽ Skip: Single tx gas ($${gasCost.toFixed(3)}) exceeds max ($${MAX_GAS_USD})`);
            return false;
        }

        const currentPrice = await getPrice(tokenSymbol);
        const usdtBalance = await getUSDTBalance();
        if (usdtBalance < TRADE_SIZE_USD + 5) return false;

        // Approve & swap
        const usdtContract = new ethers.Contract(USDT, ERC20_ABI, wallet);
        const allowance = await usdtContract.allowance(wallet.address, PANCAKE_ROUTER);
        if (allowance < ethers.parseUnits(TRADE_SIZE_USD.toString(), 18)) {
            const tx = await usdtContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await tx.wait();
        }

        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const amountIn = ethers.parseUnits(TRADE_SIZE_USD.toString(), 18);
        const amounts = await router.getAmountsOut(amountIn, [USDT, token.addr]);
        const minOut = (amounts[1] * 995n) / 1000n; // 0.5% SLIPPAGE MAX (FIXED!)

        console.log(`   🔄 BUY ${tokenSymbol} (${(decision.confidence * 100).toFixed(0)}% conf, ${decision.decisionTime}ms)`);
        const tx = await router.swapExactTokensForTokens(amountIn, minOut, [USDT, token.addr], wallet.address, Math.floor(Date.now() / 1000) + 1200, { gasLimit: 300000 });
        await tx.wait();

        positions[tokenSymbol] = {
            entryPrice: currentPrice,
            size: TRADE_SIZE_USD,
            openedAt: Date.now(),
            state: decision.state,
            action: 'buy'
        };

        console.log(`   ✅ BOUGHT ${tokenSymbol} @ $${currentPrice.toFixed(2)}`);
        return true;
    } catch (e) {
        console.error(`   ❌ BUY FAILED:`, e.message.substring(0, 40));
        return false;
    }
}

async function sellToken(tokenSymbol, reason) {
    const token = TOKENS[tokenSymbol];
    if (!token) return false;

    try {
        const balance = await getTokenBalance(tokenSymbol);
        if (balance < 0.0001) return false;

        const tokenContract = new ethers.Contract(token.addr, ERC20_ABI, wallet);
        const amount = ethers.parseUnits(balance.toString(), token.decimals);
        const allowance = await tokenContract.allowance(wallet.address, PANCAKE_ROUTER);
        if (allowance < amount) {
            const tx = await tokenContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await tx.wait();
        }

        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const amounts = await router.getAmountsOut(amount, [token.addr, USDT]);
        const minOut = (amounts[1] * 995n) / 1000n; // 0.5% SLIPPAGE MAX (FIXED!)

        console.log(`   🔄 SELL ${tokenSymbol} (${reason})`);
        const tx = await router.swapExactTokensForTokens(amount, minOut, [token.addr, USDT], wallet.address, Math.floor(Date.now() / 1000) + 1200, { gasLimit: 300000 });
        await tx.wait();

        // LEARN FROM THIS TRADE
        const pos = positions[tokenSymbol];
        if (pos) {
            const currentPrice = await getPrice(tokenSymbol);
            const profitPercent = ((currentPrice - pos.entryPrice) / pos.entryPrice) * 100;
            const holdTime = (Date.now() - pos.openedAt) / 60000;
            const reward = calculateReward(profitPercent, holdTime);

            // Get current state for learning
            const prices = priceHistory[tokenSymbol] || [currentPrice];
            const rsi = calculateRSI(prices);
            const momentum = calculateMomentum(prices);
            const newState = getState(rsi, momentum, profitPercent);

            // Q-LEARNING: Teach the brain!
            learn(pos.state, pos.action, reward, newState);

            // Update stats
            brain.totalTrades++;
            if (profitPercent > 0) brain.winningTrades++;
            brain.totalProfit += profitPercent * pos.size / 100;
            saveBrain();

            console.log(`   💰 P/L: ${profitPercent >= 0 ? '+' : ''}${profitPercent.toFixed(2)}% | Total: $${brain.totalProfit.toFixed(2)} | Win: ${(brain.winningTrades / brain.totalTrades * 100).toFixed(0)}%`);
        }

        delete positions[tokenSymbol];
        console.log(`   ✅ SOLD ${tokenSymbol}`);
        return true;
    } catch (e) {
        console.error(`   ❌ SELL FAILED:`, e.message.substring(0, 40));
        return false;
    }
}

// ============================================================
// MAIN LOOP
// ============================================================

async function scan() {
    if (isExecuting) return;
    isExecuting = true;

    try {
        console.log(`\n${'═'.repeat(60)}`);
        console.log(`🚀 ${new Date().toLocaleTimeString()} | ULTRA-SCALP | Brain: ${Object.keys(brain.qTable).length} states | Win: ${(brain.winningTrades / brain.totalTrades * 100 || 0).toFixed(0)}%`);

        const usdtBalance = await getUSDTBalance();
        console.log(`💵 USDT: $${usdtBalance.toFixed(2)} | Explore: ${(brain.explorationRate * 100).toFixed(0)}%`);

        let bestBuy = null;

        for (const tokenSymbol of Object.keys(TOKENS)) {
            const price = await getPrice(tokenSymbol);
            if (!price) continue;

            // Update price history
            if (!priceHistory[tokenSymbol]) priceHistory[tokenSymbol] = [];
            priceHistory[tokenSymbol].push(price);
            if (priceHistory[tokenSymbol].length > 30) priceHistory[tokenSymbol].shift();

            const prices = priceHistory[tokenSymbol];
            if (prices.length < 10) continue;

            const rsi = calculateRSI(prices);
            const momentum = calculateMomentum(prices);
            const balance = await getTokenBalance(tokenSymbol);
            const hasPosition = balance > 0.0001;

            if (hasPosition) {
                if (!positions[tokenSymbol]) {
                    positions[tokenSymbol] = { entryPrice: price, size: balance * price, openedAt: Date.now(), state: 'unknown', action: 'hold' };
                }

                const pos = positions[tokenSymbol];
                const priceChange = ((price - pos.entryPrice) / pos.entryPrice) * 100;
                const decision = makeDecision(tokenSymbol, prices, price, rsi, momentum, priceChange);

                console.log(`📊 ${tokenSymbol}: ${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}% | RSI:${decision.rsi} | M:${decision.momentum}% | ${decision.reason}`);

                // Check exit conditions
                if (priceChange >= TAKE_PROFIT_PERCENT) {
                    await sellToken(tokenSymbol, `TP +${priceChange.toFixed(1)}%`);
                } else if (priceChange <= STOP_LOSS_PERCENT) {
                    await sellToken(tokenSymbol, `SL ${priceChange.toFixed(1)}%`);
                } else if (decision.action === 'sell' && decision.confidence > MIN_CONFIDENCE) {
                    await sellToken(tokenSymbol, `AI SELL ${(decision.confidence * 100).toFixed(0)}%`);
                }
            } else {
                // Look for buy opportunities
                const decision = makeDecision(tokenSymbol, prices, price, rsi, momentum, 0);

                if (decision.action === 'buy' && decision.confidence >= MIN_CONFIDENCE) {
                    if (!bestBuy || decision.confidence > bestBuy.confidence) {
                        bestBuy = { token: tokenSymbol, price, decision };
                    }
                }
            }
        }

        // Execute best buy if found
        if (bestBuy && usdtBalance >= TRADE_SIZE_USD + 10 && Object.keys(positions).length < 3) {
            console.log(`🎯 Best signal: ${bestBuy.token} (${(bestBuy.decision.confidence * 100).toFixed(0)}% | ${bestBuy.decision.reason})`);
            await buyToken(bestBuy.token, bestBuy.decision);
        }

    } catch (e) {
        console.error('Scan error:', e.message);
    }

    isExecuting = false;
}

// === MAIN ===
(async () => {
    console.log('🚀 ULTRA-SCALP BOT with Q-LEARNING');
    console.log('═══════════════════════════════════');
    console.log(`📍 Wallet: ${wallet.address}`);
    console.log(`💰 Trade: $${TRADE_SIZE_USD} | TP: +${TAKE_PROFIT_PERCENT}% | SL: ${STOP_LOSS_PERCENT}%`);
    console.log(`⚡ Indicators: RSI + Momentum + EMA (fast, no conflicts)`);
    console.log(`🧠 AI: Q-Learning (self-improving with each trade)\n`);

    loadBrain();

    console.log(`📊 Q-Table states: ${Object.keys(brain.qTable).length}`);
    console.log(`📈 Total profit: $${brain.totalProfit.toFixed(2)}`);
    console.log(`🎲 Exploration rate: ${(brain.explorationRate * 100).toFixed(0)}%\n`);

    await scan();
    setInterval(scan, CHECK_INTERVAL);
})().catch(e => {
    console.error('FATAL:', e.message);
    process.exit(1);
});
