/**
 * 🎓 SELF-LEARNING AI BOT (Q-Learning + Logic)
 * 
 * FEATURES:
 * 1. Q-Learning: Learns from every trade outcome
 * 2. Logic Agents: RSI + Momentum for initial guidance
 * 3. Profit-Only: Safety net (never sell at loss)
 * 4. Experience Replay: Learns faster from past data
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');
const RSIAgent = require('./trading-engine/ai/agents/rsi-agent');
const MomentumAgent = require('./trading-engine/ai/agents/momentum-agent');
const RLAgent = require('./trading-engine/ai/agents/rl-agent');
const fs = require('fs');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed2.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const TRADE_SIZE = 50;
const MIN_PROFIT = 0.030; // 3%
const RSI_BUY = 35;

const PANCAKE = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const USDT = '0x55d398326f99059fF775485246999027B3197955';

const TOKENS = {
    WBNB: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
    ETH: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',
    BTCB: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c',
    XRP: '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE',
    DOT: '0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402',
    LTC: '0x4338665CBB7B2485A8855A139b75D5e34AB0DB94'
};

const RABI = ['function getAmountsOut(uint,address[]) view returns (uint[])', 'function swapExactTokensForTokens(uint,uint,address[],address,uint) external returns (uint[])'];
const EABI = ['function balanceOf(address) view returns (uint256)', 'function approve(address,uint256) external returns (bool)', 'function allowance(address,address) view returns (uint256)'];

// Initialize Agents
const rsiAgent = new RSIAgent();
const momentumAgent = new MomentumAgent();
const rlAgent = new RLAgent({ learningRate: 0.1, explorationRate: 0.2 });

// State
let position = null;
let totalProfit = 0;
let trades = 0;
let wins = 0;
let priceHistory = {};

// Initialize history
for (const name of Object.keys(TOKENS)) {
    priceHistory[name] = [];
}

async function getPrice(addr) {
    try {
        const r = new ethers.Contract(PANCAKE, RABI, provider);
        const a = await r.getAmountsOut(ethers.parseUnits('100', 18), [USDT, addr]);
        return 100 / parseFloat(ethers.formatUnits(a[1], 18));
    } catch { return null; }
}

async function getUSDT() {
    const c = new ethers.Contract(USDT, EABI, provider);
    return parseFloat(ethers.formatUnits(await c.balanceOf(wallet.address), 18));
}

async function buildHistory() {
    console.log('⏳ Gathering market data for AI training...');
    for (const [name, addr] of Object.entries(TOKENS)) {
        const price = await getPrice(addr);
        if (price) {
            priceHistory[name].push(price);
            if (priceHistory[name].length > 20) priceHistory[name].shift();
        }
    }
}

function getMarketState(name, prices) {
    // Create state object for RL Agent
    const current = prices[prices.length - 1];
    const prev = prices[0];
    const change = ((current - prev) / prev) * 100;
    const rsi = rsiAgent.calculateRSI(prices);

    return {
        priceChange24h: change, // approximation
        rsi: rsi,
        sentiment: 0.5, // neutral default
        whaleSignal: 'neutral',
        volume: 1.0
    };
}

async function analyzeWithAI(name) {
    const prices = priceHistory[name];
    if (prices.length < 15) return { signal: 'hold' };

    // 1. Classical Signal (RSI + Momentum)
    const rsiResult = await rsiAgent.analyze(prices);
    const momentumResult = await momentumAgent.analyze(prices);

    let technicalSignal = 'hold';
    if (rsiResult.rsi <= RSI_BUY) technicalSignal = 'buy';
    if (momentumResult.signal === 'buy' && rsiResult.rsi < 50) technicalSignal = 'buy';

    // 2. RL Agent Decision
    const marketState = getMarketState(name, prices);
    const stateStr = rlAgent.getState(marketState);
    const rlAction = rlAgent.chooseAction(stateStr);

    // 3. Consensus (Logic + Learning)
    // If RL matches Technical OR RL is exploring/very confident
    if (technicalSignal === 'buy' || rlAction === 'buy_large') {
        const qValue = rlAgent.getQValue(stateStr, rlAction);
        return {
            signal: 'buy',
            reason: `Tech:${technicalSignal} + RL:${rlAction} (Q=${qValue.toFixed(2)})`,
            state: stateStr,
            action: rlAction
        };
    }

    return { signal: 'hold' };
}

async function buy(name, addr, analysis) {
    if (position) return false;

    console.log(`\n🔵 AI BUY: ${name} (${analysis.reason})...`);
    try {
        const usdt = new ethers.Contract(USDT, EABI, wallet);
        const router = new ethers.Contract(PANCAKE, RABI, wallet);
        const amt = ethers.parseUnits(TRADE_SIZE.toString(), 18);
        const amounts = await router.getAmountsOut(amt, [USDT, addr]);
        const min = (amounts[1] * 995n) / 1000n;

        const allow = await usdt.allowance(wallet.address, PANCAKE);
        if (allow < amt) {
            await (await usdt.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();
        }

        const entryPrice = await getPrice(addr);
        await (await router.swapExactTokensForTokens(amt, min, [USDT, addr], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        position = {
            name,
            addr,
            entryPrice,
            size: TRADE_SIZE,
            openedAt: Date.now(),
            aiState: analysis.state,    // Save for learning
            aiAction: analysis.action   // Save for learning
        };

        console.log(`   ✅ BOUGHT @ $${entryPrice.toFixed(4)}`);
        console.log(`   🎯 Target: $${(entryPrice * (1 + MIN_PROFIT)).toFixed(4)} (+${(MIN_PROFIT * 100).toFixed(1)}%)`);
        return true;
    } catch (e) {
        console.log(`   ❌ Failed: ${e.message.slice(0, 50)}`);
        return false;
    }
}

async function checkProfit() {
    if (!position) return;

    const currentPrice = await getPrice(position.addr);
    if (!currentPrice) return;

    const pnl = (currentPrice - position.entryPrice) / position.entryPrice;

    // REWARD CALCULATION FOR RL
    // If trade closes, we calculate reward (Profit * 10)

    if (pnl >= MIN_PROFIT) {
        console.log(`\n🔴 TAKE PROFIT ${position.name} (+${(pnl * 100).toFixed(2)}%)...`);
        try {
            const token = new ethers.Contract(position.addr, EABI, wallet);
            const router = new ethers.Contract(PANCAKE, RABI, wallet);
            const bal = await token.balanceOf(wallet.address);

            const allow = await token.allowance(wallet.address, PANCAKE);
            if (allow < bal) await (await token.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();

            const amounts = await router.getAmountsOut(bal, [position.addr, USDT]);
            const min = (amounts[1] * 995n) / 1000n;
            await (await router.swapExactTokensForTokens(bal, min, [position.addr, USDT], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

            const got = parseFloat(ethers.formatUnits(amounts[1], 18));
            const profit = got - position.size;
            totalProfit += profit;
            trades++;
            wins++;

            // 🎓 LEARN: Positive Reward
            const reward = pnl * 100; // e.g. 0.03 * 100 = 3
            // Next state is slightly better (profit taken)
            const nextState = position.aiState; // simplified for now
            rlAgent.learn(position.aiState, position.aiAction, reward, nextState);
            console.log(`   🎓 RL Agent Learned: Reward +${reward.toFixed(2)}`);

            console.log(`   ✅ SOLD for $${got.toFixed(2)} | PROFIT: +$${profit.toFixed(2)}`);
            position = null;
        } catch (e) { console.log(`   ❌ Sell failed: ${e.message}`); }
    } else {
        // Log status but don't learn yet (only learn on close)
        console.log(`   📍 ${position.name}: ${(pnl * 100).toFixed(2)}% | Q-Table Size: ${Object.keys(rlAgent.qTable).length}`);
    }
}

async function cycle() {
    // 1. Update prices & history
    for (const [name, addr] of Object.entries(TOKENS)) {
        const price = await getPrice(addr);
        if (price) {
            priceHistory[name].push(price);
            if (priceHistory[name].length > 20) priceHistory[name].shift();
        }
    }

    // 2. Manage Position or Find Entry
    if (position) {
        await checkProfit();
    } else {
        const usdt = await getUSDT();
        const stats = rlAgent.getStats();
        console.log(`\n[SELF-LEARNING] USDT: $${usdt.toFixed(2)} | Profit: +$${totalProfit.toFixed(2)} | WinRate: ${stats.winRate}`);

        if (usdt >= TRADE_SIZE + 5) {
            for (const [name, addr] of Object.entries(TOKENS)) {
                const analysis = await analyzeWithAI(name);
                if (analysis.signal === 'buy') {
                    await buy(name, addr, analysis);
                    break;
                }
            }
        }
    }
}

async function main() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🎓 SELF-LEARNING TRADING BOT');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('✅ Agents: RL (Q-Learning) + RSI + Momentum');
    console.log(`✅ Strategy: $${TRADE_SIZE} | Target: +${(MIN_PROFIT * 100)}%`);
    console.log('✅ Learning: Active (Rewards on Profit)');

    // Initial data build
    await buildHistory();
    await buildHistory();

    console.log('\n🚀 Starting Learning Loop (every 10s)...');
    setInterval(cycle, 10000);
}

main().catch(console.error);
