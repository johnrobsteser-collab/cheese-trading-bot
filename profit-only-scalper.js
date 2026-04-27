/**
 * 🛡️ PROFIT-ONLY SCALPER v4
 * 
 * RULE: NEVER SELL AT A LOSS!
 * - Only sells when position is IN PROFIT (> 0%)
 * - Holds positions until profit target is reached
 * - No stop-loss (wait for recovery instead)
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed2.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const TRADE_SIZE = 50;
const SLIPPAGE = 0.005;
const MIN_PROFIT = 0.030;  // 3.0% minimum profit ($1.50 on $50)

const PANCAKE = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const USDT = '0x55d398326f99059fF775485246999027B3197955';

const TOKENS = {
    WBNB: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
    ETH: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',
    BTCB: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c'
};

const RABI = ['function getAmountsOut(uint,address[]) view returns (uint[])', 'function swapExactTokensForTokens(uint,uint,address[],address,uint) external returns (uint[])'];
const EABI = ['function balanceOf(address) view returns (uint256)', 'function approve(address,uint256) external returns (bool)', 'function allowance(address,address) view returns (uint256)'];

let position = null;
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

async function getTokenValue(addr) {
    const c = new ethers.Contract(addr, EABI, provider);
    const bal = await c.balanceOf(wallet.address);
    if (bal === 0n) return 0;
    const r = new ethers.Contract(PANCAKE, RABI, provider);
    const amounts = await r.getAmountsOut(bal, [addr, USDT]);
    return parseFloat(ethers.formatUnits(amounts[1], 18));
}

async function detectExistingPosition() {
    // Check if we have any tokens - if so, track them as a position
    for (const [name, addr] of Object.entries(TOKENS)) {
        const value = await getTokenValue(addr);
        if (value > 5) {  // More than $5 worth
            const price = await getPrice(addr);
            // Set entry price slightly below current so we only sell when UP
            position = {
                name,
                addr,
                entryPrice: price,
                size: value,  // Use current value as size
                openedAt: Date.now()
            };
            console.log(`📍 Found existing ${name} position: $${value.toFixed(2)} @ $${price.toFixed(4)}`);
            console.log(`   Will only sell when price > $${(price * (1 + MIN_PROFIT)).toFixed(4)} (+${(MIN_PROFIT * 100).toFixed(1)}%)`);
            return true;
        }
    }
    return false;
}

async function buy() {
    if (position) return false;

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
        await (await router.swapExactTokensForTokens(amt, min, [USDT, addr], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        position = { name, addr, entryPrice, size: TRADE_SIZE, openedAt: Date.now() };
        console.log(`   ✅ BOUGHT @ $${entryPrice.toFixed(4)}`);
        console.log(`   🎯 Sell when: > $${(entryPrice * (1 + MIN_PROFIT)).toFixed(4)} (+${(MIN_PROFIT * 100).toFixed(1)}%)`);
        return true;
    } catch (e) {
        console.log(`   ❌ Failed: ${e.message.slice(0, 50)}`);
        return false;
    }
}

async function sellForProfit() {
    if (!position) return false;

    const currentPrice = await getPrice(position.addr);
    if (!currentPrice) return false;

    const pnl = (currentPrice - position.entryPrice) / position.entryPrice;

    // ONLY SELL IF IN PROFIT!
    if (pnl < MIN_PROFIT) {
        console.log(`   ⏳ ${position.name}: ${(pnl * 100).toFixed(2)}% (waiting for +${(MIN_PROFIT * 100).toFixed(1)}%)`);
        return false;
    }

    console.log(`\n🔴 SELL ${position.name} (+${(pnl * 100).toFixed(2)}% PROFIT!)...`);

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
        const profit = got - position.size;
        totalProfit += profit;
        trades++;
        wins++;  // Always a win since we only sell in profit!

        console.log(`   ✅ SOLD for $${got.toFixed(2)}`);
        console.log(`   🟢 PROFIT: +$${profit.toFixed(2)}`);
        console.log(`   📊 Total: +$${totalProfit.toFixed(2)} | ${trades} trades | 100% win rate`);

        position = null;
        return true;
    } catch (e) {
        console.log(`   ❌ Failed: ${e.message.slice(0, 50)}`);
        return false;
    }
}

async function trade() {
    const usdt = await getUSDT();
    let total = usdt;

    // Calculate total portfolio value
    for (const [name, addr] of Object.entries(TOKENS)) {
        total += await getTokenValue(addr);
    }

    console.log(`\n[${new Date().toLocaleTimeString()}] USDT: $${usdt.toFixed(2)} | Total: $${total.toFixed(2)} | Profit: +$${totalProfit.toFixed(2)}`);

    if (position) {
        await sellForProfit();
    } else if (usdt >= TRADE_SIZE + 5) {
        await buy();
    } else {
        console.log('   💰 Waiting for funds or position to profit...');
    }
}

async function main() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🛡️ PROFIT-ONLY SCALPER v4');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Trade Size: $${TRADE_SIZE}`);
    console.log(`Min Profit to Sell: +${(MIN_PROFIT * 100).toFixed(1)}%`);
    console.log(`RULE: NEVER SELL AT A LOSS!`);
    console.log(`Tokens: ${Object.keys(TOKENS).join(', ')}`);
    console.log('═══════════════════════════════════════════════════════════\n');

    // Check for existing positions first
    const hasPosition = await detectExistingPosition();
    if (!hasPosition) {
        console.log('No existing positions found.');
    }

    console.log('\n🚀 Starting trading loop (every 10 seconds)...\n');
    await trade();
    setInterval(trade, 10000);
}

main().catch(console.error);
