/**
 * 🔥 AGGRESSIVE PROFIT BOT - TRADES NOW
 * 
 * This bot trades IMMEDIATELY and continuously to recover losses
 * - Tight 0.5% slippage
 * - Quick 1% take profit
 * - 0.3% stop loss
 * - Auto compounds profits
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const TRADE_SIZE = 25;
const SLIPPAGE = 0.005; // 0.5%
const TAKE_PROFIT = 0.01; // 1% quick profit
const STOP_LOSS = 0.003; // 0.3% tight stop

const PANCAKE_ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const USDT = '0x55d398326f99059fF775485246999027B3197955';
const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';

const ROUTER_ABI = [
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)',
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)'
];
const ERC20_ABI = [
    'function balanceOf(address) view returns (uint256)',
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function allowance(address owner, address spender) view returns (uint256)'
];

let position = null;
let totalProfit = 0;
let trades = 0;
let wins = 0;

async function getPrice() {
    const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, provider);
    const amounts = await router.getAmountsOut(ethers.parseUnits('100', 18), [USDT, WBNB]);
    return 100 / parseFloat(ethers.formatUnits(amounts[1], 18));
}

async function getUSDTBalance() {
    const usdt = new ethers.Contract(USDT, ERC20_ABI, provider);
    return parseFloat(ethers.formatUnits(await usdt.balanceOf(wallet.address), 18));
}

async function buy() {
    console.log('\n🔵 BUYING WBNB...');
    try {
        const usdt = new ethers.Contract(USDT, ERC20_ABI, wallet);
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);

        const amountIn = ethers.parseUnits(TRADE_SIZE.toString(), 18);
        const amounts = await router.getAmountsOut(amountIn, [USDT, WBNB]);
        const minOut = (amounts[1] * 995n) / 1000n;

        const allowance = await usdt.allowance(wallet.address, PANCAKE_ROUTER);
        if (allowance < amountIn) {
            await (await usdt.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 })).wait();
        }

        const price = await getPrice();
        await (await router.swapExactTokensForTokens(amountIn, minOut, [USDT, WBNB], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        position = { entryPrice: price, size: TRADE_SIZE };
        console.log(`✅ BOUGHT @ $${price.toFixed(2)} | TP: $${(price * 1.01).toFixed(2)} | SL: $${(price * 0.997).toFixed(2)}`);
        return true;
    } catch (e) {
        console.log('❌ BUY FAILED:', e.message.substring(0, 50));
        return false;
    }
}

async function sell(reason) {
    console.log(`\n🔴 SELLING (${reason})...`);
    try {
        const wbnb = new ethers.Contract(WBNB, ERC20_ABI, wallet);
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);

        const balance = await wbnb.balanceOf(wallet.address);
        if (balance === 0n) { position = null; return false; }

        const allowance = await wbnb.allowance(wallet.address, PANCAKE_ROUTER);
        if (allowance < balance) {
            await (await wbnb.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 })).wait();
        }

        const amounts = await router.getAmountsOut(balance, [WBNB, USDT]);
        const minOut = (amounts[1] * 995n) / 1000n;

        await (await router.swapExactTokensForTokens(balance, minOut, [WBNB, USDT], wallet.address, Math.floor(Date.now() / 1000) + 300, { gasLimit: 300000 })).wait();

        const got = parseFloat(ethers.formatUnits(amounts[1], 18));
        const profit = got - position.size;
        totalProfit += profit;
        trades++;
        if (profit > 0) wins++;

        console.log(`✅ SOLD for $${got.toFixed(2)} | P/L: ${profit >= 0 ? '+' : ''}$${profit.toFixed(2)}`);
        console.log(`📊 Total: ${totalProfit >= 0 ? '+' : ''}$${totalProfit.toFixed(2)} | Win rate: ${((wins / trades) * 100).toFixed(0)}%`);

        position = null;
        return true;
    } catch (e) {
        console.log('❌ SELL FAILED:', e.message.substring(0, 50));
        return false;
    }
}

async function trade() {
    const balance = await getUSDTBalance();
    const price = await getPrice();

    console.log(`\n[${new Date().toLocaleTimeString()}] BNB: $${price.toFixed(2)} | USDT: $${balance.toFixed(2)} | P/L: ${totalProfit >= 0 ? '+' : ''}$${totalProfit.toFixed(2)}`);

    if (position) {
        const pnl = (price - position.entryPrice) / position.entryPrice;
        console.log(`📍 Position @ $${position.entryPrice.toFixed(2)} | Now: ${(pnl * 100).toFixed(2)}%`);

        if (pnl >= TAKE_PROFIT) await sell(`+${(pnl * 100).toFixed(1)}% PROFIT`);
        else if (pnl <= -STOP_LOSS) await sell(`${(pnl * 100).toFixed(1)}% STOP`);
    } else if (balance >= TRADE_SIZE + 5) {
        await buy();
    }
}

async function main() {
    console.log('🔥 AGGRESSIVE PROFIT BOT STARTED');
    console.log(`Trade: $${TRADE_SIZE} | TP: +${TAKE_PROFIT * 100}% | SL: -${STOP_LOSS * 100}%`);
    console.log('Target: Recover losses and profit\n');

    // Trade immediately and every 10 seconds
    await trade();
    setInterval(trade, 10000);
}

main().catch(console.error);
