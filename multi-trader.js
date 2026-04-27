/**
 * 🎯 MULTI-COIN AGGRESSIVE TRADER
 * Scans multiple coins and trades the best opportunities
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed2.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const TRADE_SIZE = 20;
const SLIPPAGE = 0.005;
const TP = 0.012; // 1.2% take profit
const SL = 0.004; // 0.4% stop loss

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

let positions = {};
let history = {};
let profit = 0;
let trades = 0;
let wins = 0;

async function getPrice(addr) {
    try {
        const r = new ethers.Contract(PANCAKE, RABI, provider);
        const a = await r.getAmountsOut(ethers.parseUnits('100', 18), [USDT, addr]);
        return 100 / parseFloat(ethers.formatUnits(a[1], 18));
    } catch { return null; }
}

async function getBalance() {
    const u = new ethers.Contract(USDT, EABI, provider);
    return parseFloat(ethers.formatUnits(await u.balanceOf(wallet.address), 18));
}

async function buy(name, addr) {
    console.log(`🔵 BUY ${name}...`);
    try {
        const usdt = new ethers.Contract(USDT, EABI, wallet);
        const router = new ethers.Contract(PANCAKE, RABI, wallet);
        const amt = ethers.parseUnits(TRADE_SIZE.toString(), 18);
        const amounts = await router.getAmountsOut(amt, [USDT, addr]);
        const min = (amounts[1] * 995n) / 1000n;

        const allow = await usdt.allowance(wallet.address, PANCAKE);
        if (allow < amt) await (await usdt.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();

        const price = await getPrice(addr);
        await (await router.swapExactTokensForTokens(amt, min, [USDT, addr], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        positions[name] = { addr, entry: price, size: TRADE_SIZE };
        console.log(`✅ ${name} @ $${price.toFixed(2)} | TP: +${(TP * 100).toFixed(1)}% | SL: -${(SL * 100).toFixed(1)}%`);
        return true;
    } catch (e) { console.log(`❌ ${name}: ${e.message.slice(0, 40)}`); return false; }
}

async function sell(name, reason) {
    const pos = positions[name];
    if (!pos) return false;
    console.log(`🔴 SELL ${name} (${reason})...`);
    try {
        const token = new ethers.Contract(pos.addr, EABI, wallet);
        const router = new ethers.Contract(PANCAKE, RABI, wallet);
        const bal = await token.balanceOf(wallet.address);
        if (bal === 0n) { delete positions[name]; return false; }

        const allow = await token.allowance(wallet.address, PANCAKE);
        if (allow < bal) await (await token.approve(PANCAKE, ethers.MaxUint256, { gasLimit: 100000 })).wait();

        const amounts = await router.getAmountsOut(bal, [pos.addr, USDT]);
        const min = (amounts[1] * 995n) / 1000n;
        await (await router.swapExactTokensForTokens(bal, min, [pos.addr, USDT], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        const got = parseFloat(ethers.formatUnits(amounts[1], 18));
        const pnl = got - pos.size;
        profit += pnl;
        trades++;
        if (pnl > 0) wins++;

        console.log(`✅ ${name} sold $${got.toFixed(2)} | P/L: ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)} | Total: ${profit >= 0 ? '+' : ''}$${profit.toFixed(2)}`);
        delete positions[name];
        return true;
    } catch (e) { console.log(`❌ ${e.message.slice(0, 40)}`); return false; }
}

async function scan() {
    const bal = await getBalance();
    console.log(`\n[${new Date().toLocaleTimeString()}] USDT: $${bal.toFixed(2)} | Profit: ${profit >= 0 ? '+' : ''}$${profit.toFixed(2)} | Trades: ${trades} | Wins: ${wins}`);

    // Check positions
    for (const [name, pos] of Object.entries(positions)) {
        const price = await getPrice(pos.addr);
        if (!price) continue;
        const pnl = (price - pos.entry) / pos.entry;
        console.log(`📍 ${name}: ${(pnl * 100).toFixed(2)}%`);
        if (pnl >= TP) await sell(name, `+${(pnl * 100).toFixed(1)}% TP`);
        else if (pnl <= -SL) await sell(name, `${(pnl * 100).toFixed(1)}% SL`);
    }

    // Find best entry
    if (Object.keys(positions).length < 3 && bal >= TRADE_SIZE + 5) {
        let best = { name: null, momentum: 0 };
        for (const [name, addr] of Object.entries(TOKENS)) {
            if (positions[name]) continue;
            const price = await getPrice(addr);
            if (!price) continue;
            if (!history[name]) history[name] = [];
            history[name].push(price);
            if (history[name].length > 5) history[name].shift();
            if (history[name].length >= 2) {
                const mom = (price - history[name][0]) / history[name][0] * 100;
                console.log(`   ${name}: $${price.toFixed(2)} | Mom: ${mom.toFixed(2)}%`);
                if (mom > best.momentum && mom > 0.05) best = { name, addr, momentum: mom };
            }
        }
        if (best.name) await buy(best.name, best.addr);
    }
}

async function main() {
    console.log('🎯 MULTI-COIN AGGRESSIVE TRADER');
    console.log(`Coins: ${Object.keys(TOKENS).join(', ')}`);
    console.log(`Trade: $${TRADE_SIZE} | TP: +${TP * 100}% | SL: -${SL * 100}%\n`);
    await scan();
    setInterval(scan, 8000);
}

main().catch(console.error);
