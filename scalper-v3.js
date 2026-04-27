/**
 * 🔥 FIXED SCALPER v3 - PROPER LOGIC
 * 
 * CRITICAL FIXES:
 * 1. NO position detection - just trade fresh each cycle
 * 2. Sell ALL existing tokens first to reset, then start fresh trades
 * 3. Simple cycle: Buy -> Wait for TP/SL -> Sell -> Repeat
 * 4. One position at a time for simplicity
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed2.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const TRADE_SIZE = 30;
const SLIPPAGE = 0.005;
const TP = 0.008;  // 0.8% take profit
const SL = 0.004;  // 0.4% stop loss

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

let position = null;  // Single position tracking
let totalProfit = 0;
let trades = 0;
let wins = 0;
let tokenIndex = 0;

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

async function getTokenBalance(addr) {
    const c = new ethers.Contract(addr, EABI, provider);
    return await c.balanceOf(wallet.address);
}

async function sellAll() {
    console.log('\n🧹 Selling all existing tokens to start fresh...');
    for (const [name, addr] of Object.entries(TOKENS)) {
        const bal = await getTokenBalance(addr);
        if (bal > 0n) {
            console.log(`   Selling ${name}...`);
            try {
                const token = new ethers.Contract(addr, EABI, wallet);
                const router = new ethers.Contract(PANCAKE, RABI, wallet);

                const allow = await token.allowance(wallet.address, PANCAKE);
                if (allow < bal) await (await token.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();

                const amounts = await router.getAmountsOut(bal, [addr, USDT]);
                const min = (amounts[1] * 995n) / 1000n;
                await (await router.swapExactTokensForTokens(bal, min, [addr, USDT], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

                console.log(`   ✅ Sold ${name} for $${parseFloat(ethers.formatUnits(amounts[1], 18)).toFixed(2)}`);
            } catch (e) {
                console.log(`   ⚠️ Failed to sell ${name}: ${e.message.slice(0, 40)}`);
            }
        }
    }
    const usdt = await getUSDT();
    console.log(`\n💰 Starting Fresh Balance: $${usdt.toFixed(2)}\n`);
    return usdt;
}

async function buy() {
    const tokenNames = Object.keys(TOKENS);
    const name = tokenNames[tokenIndex % tokenNames.length];
    tokenIndex++;
    const addr = TOKENS[name];

    console.log(`\n🔵 BUY ${name}...`);
    try {
        const usdt = new ethers.Contract(USDT, EABI, wallet);
        const router = new ethers.Contract(PANCAKE, RABI, wallet);
        const amt = ethers.parseUnits(TRADE_SIZE.toString(), 18);
        const amounts = await router.getAmountsOut(amt, [USDT, addr]);
        const min = (amounts[1] * 995n) / 1000n;

        const allow = await usdt.allowance(wallet.address, PANCAKE);
        if (allow < amt) {
            console.log('   Approving USDT...');
            await (await usdt.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();
        }

        const entryPrice = await getPrice(addr);
        console.log(`   Entry: $${entryPrice.toFixed(4)}`);

        await (await router.swapExactTokensForTokens(amt, min, [USDT, addr], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        position = { name, addr, entryPrice, size: TRADE_SIZE, openedAt: Date.now() };
        console.log(`   ✅ BOUGHT @ $${entryPrice.toFixed(4)}`);
        console.log(`   🎯 TP: $${(entryPrice * (1 + TP)).toFixed(4)} (+${(TP * 100).toFixed(1)}%)`);
        console.log(`   🛑 SL: $${(entryPrice * (1 - SL)).toFixed(4)} (-${(SL * 100).toFixed(1)}%)`);
        return true;
    } catch (e) {
        console.log(`   ❌ Failed: ${e.message.slice(0, 50)}`);
        return false;
    }
}

async function sell(reason) {
    if (!position) return false;
    console.log(`\n🔴 SELL ${position.name} (${reason})...`);

    try {
        const token = new ethers.Contract(position.addr, EABI, wallet);
        const router = new ethers.Contract(PANCAKE, RABI, wallet);
        const bal = await token.balanceOf(wallet.address);

        if (bal === 0n) {
            position = null;
            return false;
        }

        const allow = await token.allowance(wallet.address, PANCAKE);
        if (allow < bal) await (await token.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();

        const amounts = await router.getAmountsOut(bal, [position.addr, USDT]);
        const min = (amounts[1] * 995n) / 1000n;
        await (await router.swapExactTokensForTokens(bal, min, [position.addr, USDT], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        const got = parseFloat(ethers.formatUnits(amounts[1], 18));
        const pnl = got - position.size;
        totalProfit += pnl;
        trades++;
        if (pnl > 0) wins++;

        console.log(`   ✅ SOLD for $${got.toFixed(2)}`);
        console.log(`   ${pnl >= 0 ? '🟢' : '🔴'} P/L: ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`);
        console.log(`   📊 Total: ${totalProfit >= 0 ? '+' : ''}$${totalProfit.toFixed(2)} | ${trades} trades | ${wins} wins (${trades > 0 ? ((wins / trades) * 100).toFixed(0) : 0}%)`);

        position = null;
        return true;
    } catch (e) {
        console.log(`   ❌ Failed: ${e.message.slice(0, 50)}`);
        return false;
    }
}

async function checkPosition() {
    if (!position) return;

    const currentPrice = await getPrice(position.addr);
    if (!currentPrice) return;

    const pnl = (currentPrice - position.entryPrice) / position.entryPrice;
    const holdTime = Math.floor((Date.now() - position.openedAt) / 1000);

    console.log(`   📍 ${position.name}: $${currentPrice.toFixed(4)} | P/L: ${(pnl * 100).toFixed(2)}% | ${holdTime}s`);

    if (pnl >= TP) {
        await sell(`+${(pnl * 100).toFixed(2)}% TAKE PROFIT`);
    } else if (pnl <= -SL) {
        await sell(`${(pnl * 100).toFixed(2)}% STOP LOSS`);
    } else if (holdTime > 300) {
        // Force sell after 5 minutes if stuck
        await sell(`TIMEOUT (${holdTime}s)`);
    }
}

async function trade() {
    const usdt = await getUSDT();
    console.log(`\n[${new Date().toLocaleTimeString()}] USDT: $${usdt.toFixed(2)} | Profit: ${totalProfit >= 0 ? '+' : ''}$${totalProfit.toFixed(2)}`);

    if (position) {
        await checkPosition();
    } else if (usdt >= TRADE_SIZE + 5) {
        await buy();
    } else {
        console.log('   ⚠️ Insufficient USDT for trading');
    }
}

async function main() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🔥 FIXED SCALPER v3 - PROPER LOGIC');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Trade Size: $${TRADE_SIZE}`);
    console.log(`Take Profit: +${(TP * 100).toFixed(1)}%`);
    console.log(`Stop Loss: -${(SL * 100).toFixed(1)}%`);
    console.log(`Timeout: 5 minutes`);
    console.log(`Tokens: ${Object.keys(TOKENS).join(', ')}`);
    console.log('═══════════════════════════════════════════════════════════\n');

    // First, sell all existing tokens to start fresh
    await sellAll();

    console.log('🚀 Starting trading loop (every 8 seconds)...\n');
    await trade();
    setInterval(trade, 8000);
}

main().catch(console.error);
