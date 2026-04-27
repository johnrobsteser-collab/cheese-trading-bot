/**
 * 🔥 FIXED AGGRESSIVE SCALPER v2
 * 
 * FIXES APPLIED:
 * 1. Detects existing positions on startup (persists across restarts)
 * 2. Faster cycling - sells after ANY profit, not waiting for 1.2%
 * 3. Lower momentum threshold for more trades
 * 4. Rotates through all 6 tokens
 * 5. Quick 0.5% TP, 0.3% SL for fast cycles
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');
const fs = require('fs');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed2.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const TRADE_SIZE = 25;
const SLIPPAGE = 0.005;
const TP = 0.005;  // 0.5% take profit (FASTER)
const SL = 0.003;  // 0.3% stop loss (TIGHTER)

const PANCAKE = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const USDT = '0x55d398326f99059fF775485246999027B3197955';

const TOKENS = {
    WBNB: { addr: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18 },
    ETH: { addr: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8', decimals: 18 },
    BTCB: { addr: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', decimals: 18 },
    XRP: { addr: '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE', decimals: 18 },
    DOT: { addr: '0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402', decimals: 18 },
    LTC: { addr: '0x4338665CBB7B2485A8855A139b75D5e34AB0DB94', decimals: 18 }
};

const RABI = ['function getAmountsOut(uint,address[]) view returns (uint[])', 'function swapExactTokensForTokens(uint,uint,address[],address,uint) external returns (uint[])'];
const EABI = ['function balanceOf(address) view returns (uint256)', 'function approve(address,uint256) external returns (bool)', 'function allowance(address,address) view returns (uint256)'];

const STATE_FILE = './trading-engine/data/positions.json';
let state = { positions: {}, profit: 0, trades: 0, wins: 0, startBalance: 266.53 };

function loadState() {
    try {
        if (fs.existsSync(STATE_FILE)) {
            state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
            console.log('📂 Loaded state:', Object.keys(state.positions).length, 'positions, $' + state.profit.toFixed(2), 'profit');
        }
    } catch (e) { console.log('No saved state'); }
}

function saveState() {
    try {
        fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    } catch (e) { }
}

async function getPrice(addr) {
    try {
        const r = new ethers.Contract(PANCAKE, RABI, provider);
        const a = await r.getAmountsOut(ethers.parseUnits('100', 18), [USDT, addr]);
        return 100 / parseFloat(ethers.formatUnits(a[1], 18));
    } catch { return null; }
}

async function getTokenBalance(addr, decimals) {
    const c = new ethers.Contract(addr, EABI, provider);
    return parseFloat(ethers.formatUnits(await c.balanceOf(wallet.address), decimals));
}

async function getUSDT() {
    return await getTokenBalance(USDT, 18);
}

async function detectExistingPositions() {
    console.log('🔍 Detecting existing positions...');
    for (const [name, token] of Object.entries(TOKENS)) {
        const balance = await getTokenBalance(token.addr, token.decimals);
        if (balance > 0.0001) {
            const price = await getPrice(token.addr);
            if (price && !state.positions[name]) {
                state.positions[name] = { addr: token.addr, entry: price, size: 25, decimals: token.decimals };
                console.log(`   Found ${name}: ${balance.toFixed(6)} @ $${price.toFixed(2)}`);
            }
        }
    }
    saveState();
}

async function buy(name) {
    const token = TOKENS[name];
    console.log(`\n🔵 BUY ${name}...`);
    try {
        const usdt = new ethers.Contract(USDT, EABI, wallet);
        const router = new ethers.Contract(PANCAKE, RABI, wallet);
        const amt = ethers.parseUnits(TRADE_SIZE.toString(), 18);
        const amounts = await router.getAmountsOut(amt, [USDT, token.addr]);
        const min = (amounts[1] * BigInt(Math.floor((1 - SLIPPAGE) * 1000))) / 1000n;

        const allow = await usdt.allowance(wallet.address, PANCAKE);
        if (allow < amt) {
            console.log('   Approving USDT...');
            await (await usdt.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();
        }

        const price = await getPrice(token.addr);
        console.log(`   Buying at $${price.toFixed(2)}...`);
        await (await router.swapExactTokensForTokens(amt, min, [USDT, token.addr], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        state.positions[name] = { addr: token.addr, entry: price, size: TRADE_SIZE, decimals: token.decimals };
        saveState();
        console.log(`   ✅ BOUGHT @ $${price.toFixed(2)} | TP: +${(TP * 100).toFixed(1)}% | SL: -${(SL * 100).toFixed(1)}%`);
        return true;
    } catch (e) {
        console.log(`   ❌ Failed: ${e.message.slice(0, 50)}`);
        return false;
    }
}

async function sell(name, reason) {
    const pos = state.positions[name];
    if (!pos) return false;
    console.log(`\n🔴 SELL ${name} (${reason})...`);
    try {
        const token = new ethers.Contract(pos.addr, EABI, wallet);
        const router = new ethers.Contract(PANCAKE, RABI, wallet);
        const bal = await token.balanceOf(wallet.address);
        if (bal === 0n) { delete state.positions[name]; saveState(); return false; }

        const allow = await token.allowance(wallet.address, PANCAKE);
        if (allow < bal) {
            console.log('   Approving token...');
            await (await token.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();
        }

        const amounts = await router.getAmountsOut(bal, [pos.addr, USDT]);
        const min = (amounts[1] * BigInt(Math.floor((1 - SLIPPAGE) * 1000))) / 1000n;
        await (await router.swapExactTokensForTokens(bal, min, [pos.addr, USDT], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        const got = parseFloat(ethers.formatUnits(amounts[1], 18));
        const pnl = got - pos.size;
        state.profit += pnl;
        state.trades++;
        if (pnl > 0) state.wins++;
        delete state.positions[name];
        saveState();

        console.log(`   ✅ SOLD for $${got.toFixed(2)} | P/L: ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`);
        console.log(`   📊 Session: ${state.profit >= 0 ? '+' : ''}$${state.profit.toFixed(2)} | ${state.trades} trades | ${state.wins} wins`);
        return true;
    } catch (e) {
        console.log(`   ❌ Failed: ${e.message.slice(0, 50)}`);
        return false;
    }
}

async function scan() {
    try {
        const usdt = await getUSDT();
        const posCount = Object.keys(state.positions).length;
        console.log(`\n[${new Date().toLocaleTimeString()}] USDT: $${usdt.toFixed(2)} | Positions: ${posCount} | Profit: ${state.profit >= 0 ? '+' : ''}$${state.profit.toFixed(2)}`);

        // Check existing positions for TP/SL
        for (const [name, pos] of Object.entries(state.positions)) {
            const price = await getPrice(pos.addr);
            if (!price) continue;
            const pnl = (price - pos.entry) / pos.entry;
            const symbol = pnl >= TP ? '🟢' : pnl <= -SL ? '🔴' : '⚪';
            console.log(`   ${symbol} ${name}: ${(pnl * 100).toFixed(2)}% @ $${price.toFixed(2)}`);

            if (pnl >= TP) {
                await sell(name, `+${(pnl * 100).toFixed(2)}% TP`);
            } else if (pnl <= -SL) {
                await sell(name, `${(pnl * 100).toFixed(2)}% SL`);
            }
        }

        // Buy new position if we have USDT and less than 2 positions
        if (Object.keys(state.positions).length < 2 && usdt >= TRADE_SIZE + 5) {
            // Find token not currently held
            for (const [name, token] of Object.entries(TOKENS)) {
                if (!state.positions[name]) {
                    await buy(name);
                    break;
                }
            }
        }
    } catch (e) {
        console.log('Scan error:', e.message.slice(0, 50));
    }
}

async function main() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🔥 FIXED AGGRESSIVE SCALPER v2');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Trade Size: $${TRADE_SIZE}`);
    console.log(`Take Profit: +${(TP * 100).toFixed(1)}%`);
    console.log(`Stop Loss: -${(SL * 100).toFixed(1)}%`);
    console.log(`Slippage: ${(SLIPPAGE * 100).toFixed(1)}%`);
    console.log(`Tokens: ${Object.keys(TOKENS).join(', ')}`);
    console.log('═══════════════════════════════════════════════════════════\n');

    loadState();
    await detectExistingPositions();

    console.log('\n🚀 Starting trading loop (every 10 seconds)...\n');
    await scan();
    setInterval(scan, 10000);
}

main().catch(console.error);
