/**
 * 🧠 INTEGRATED AI PROFIT BOT
 * 
 * MERGES:
 * 1. AI Agents (RSI + Momentum) for SMART ENTRY
 * 2. Profit-Only Rule for SAFE EXIT (No Sell at Loss)
 * 3. Multi-Coin Scanning
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');
const RSIAgent = require('./trading-engine/ai/agents/rsi-agent');
const MomentumAgent = require('./trading-engine/ai/agents/momentum-agent');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed2.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const TRADE_SIZE = 50;  // Safe size
const MIN_PROFIT = 0.030; // 3% Target
const RSI_BUY = 35; // Buy when RSI < 35 (Oversold)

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

// State
let position = null;
let totalProfit = 0;
let trades = 0;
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
    console.log('⏳ Building price history for AI agents...');
    for (const [name, addr] of Object.entries(TOKENS)) {
        const price = await getPrice(addr);
        if (price) {
            priceHistory[name].push(price);
            if (priceHistory[name].length > 20) priceHistory[name].shift();
        }
    }
}

async function analyzeWithAI(name) {
    const prices = priceHistory[name];
    if (prices.length < 15) return { signal: 'hold', reason: 'Not enough data' };

    // Get Agent Signals
    const rsiResult = await rsiAgent.analyze(prices);
    const momentumResult = await momentumAgent.analyze(prices);

    // Combine Logic
    // Buy if RSI is low AND Momentum is starting to turn up
    if (rsiResult.rsi <= RSI_BUY) {
        return { signal: 'buy', reason: `RSI Oversold (${rsiResult.rsi.toFixed(1)})` };
    }

    if (momentumResult.signal === 'buy' && rsiResult.rsi < 50) {
        return { signal: 'buy', reason: `Momentum Buy + RSI OK (${rsiResult.rsi.toFixed(1)})` };
    }

    return { signal: 'hold', reason: 'No clear signal' };
}

async function buy(name, addr, reason) {
    if (position) return false;

    console.log(`\n🔵 AI BUY SIGNAL: ${name} (${reason})...`);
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

        position = { name, addr, entryPrice, size: TRADE_SIZE, openedAt: Date.now() };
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

    // AI Exit Logic: Can sell earlier if AI sees crash coming?
    // For now, stick to PROFIT ONLY rule for safety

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

            console.log(`   ✅ SOLD for $${got.toFixed(2)} | PROFIT: +$${profit.toFixed(2)}`);
            position = null;
        } catch (e) { console.log(`   ❌ Sell failed: ${e.message}`); }
    } else {
        console.log(`   📍 ${position.name}: ${(pnl * 100).toFixed(2)}% (waiting for +${(MIN_PROFIT * 100).toFixed(1)}%)`);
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
        console.log(`\n[AI SCAN] USDT: $${usdt.toFixed(2)} | Profit: +$${totalProfit.toFixed(2)}`);

        if (usdt >= TRADE_SIZE + 5) {
            // Scan all tokens with AI
            for (const [name, addr] of Object.entries(TOKENS)) {
                const analysis = await analyzeWithAI(name);
                if (analysis.signal === 'buy') {
                    await buy(name, addr, analysis.reason);
                    break; // Only buy one at a time
                }
            }
        }
    }
}

async function main() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🧠 INTEGRATED AI PROFIT BOT');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('✅ Agents Active: RSI, Momentum');
    console.log(`✅ Strategy: $${TRADE_SIZE} trades | Target: +${(MIN_PROFIT * 100)}%`);
    console.log('✅ Safety: PROFIT-ONLY EXIT (Never sell at loss)');

    // Initial data build
    await buildHistory();
    await buildHistory(); // Get a few points

    console.log('\n🚀 Starting AI Trading Loop (every 10s)...');
    setInterval(cycle, 10000);
}

main().catch(console.error);
