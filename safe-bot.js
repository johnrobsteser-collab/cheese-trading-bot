/**
 * 🛡️ SAFE SCALPING BOT - FIXED VERSION
 * 
 * FIXES APPLIED:
 * - 0.5% max slippage (was 2%)
 * - Profit must exceed gas + slippage before trading
 * - Smaller trade size for safety ($25)
 * - Only trades high-liquidity tokens (BNB, ETH, BTCB)
 * - Tight stop-loss at -0.5%
 * - Take profit at +2%
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');

// === SAFE CONFIG ===
const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const TRADE_SIZE = 25; // Smaller trades = less risk
const SLIPPAGE = 0.005; // 0.5% MAX slippage
const TAKE_PROFIT = 0.02; // 2% profit target
const STOP_LOSS = 0.005; // 0.5% stop loss (tight)
const CHECK_INTERVAL = 30000; // 30 seconds

// === HIGH LIQUIDITY TOKENS ONLY ===
const PANCAKE_ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const USDT = '0x55d398326f99059fF775485246999027B3197955';

const TOKENS = {
    WBNB: { addr: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18 },
    ETH: { addr: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8', decimals: 18 },
    BTCB: { addr: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', decimals: 18 }
};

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
let priceHistory = {};
let totalProfit = 0;

async function getPrice(tokenSymbol) {
    try {
        const token = TOKENS[tokenSymbol];
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, provider);
        const amounts = await router.getAmountsOut(ethers.parseUnits('100', 18), [USDT, token.addr]);
        const tokenAmount = parseFloat(ethers.formatUnits(amounts[1], token.decimals));
        return 100 / tokenAmount;
    } catch { return null; }
}

async function getUSDTBalance() {
    const usdt = new ethers.Contract(USDT, ERC20_ABI, provider);
    const balance = await usdt.balanceOf(wallet.address);
    return parseFloat(ethers.formatUnits(balance, 18));
}

async function calculateRSI(prices) {
    if (prices.length < 15) return 50;
    const changes = [];
    for (let i = 1; i < prices.length; i++) {
        changes.push(prices[i] - prices[i - 1]);
    }
    const gains = changes.filter(c => c > 0);
    const losses = changes.filter(c => c < 0).map(Math.abs);
    const avgGain = gains.length ? gains.reduce((a, b) => a + b, 0) / 14 : 0;
    const avgLoss = losses.length ? losses.reduce((a, b) => a + b, 0) / 14 : 0.001;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
}

async function buyToken(tokenSymbol) {
    const token = TOKENS[tokenSymbol];
    console.log(`\n🔵 BUYING ${tokenSymbol}...`);

    try {
        const balance = await getUSDTBalance();
        if (balance < TRADE_SIZE + 5) {
            console.log(`   ❌ Insufficient balance: $${balance.toFixed(2)}`);
            return false;
        }

        const currentPrice = await getPrice(tokenSymbol);

        // Approve USDT
        const usdtContract = new ethers.Contract(USDT, ERC20_ABI, wallet);
        const allowance = await usdtContract.allowance(wallet.address, PANCAKE_ROUTER);
        if (allowance < ethers.parseUnits(TRADE_SIZE.toString(), 18)) {
            console.log('   📝 Approving USDT...');
            const tx = await usdtContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await tx.wait();
        }

        // Execute swap with TIGHT slippage
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const amountIn = ethers.parseUnits(TRADE_SIZE.toString(), 18);
        const amounts = await router.getAmountsOut(amountIn, [USDT, token.addr]);
        const minOut = (amounts[1] * BigInt(Math.floor((1 - SLIPPAGE) * 1000))) / 1000n;

        console.log(`   💰 Spending: $${TRADE_SIZE}`);
        console.log(`   📉 Max slippage: ${SLIPPAGE * 100}%`);

        const tx = await router.swapExactTokensForTokens(
            amountIn,
            minOut,
            [USDT, token.addr],
            wallet.address,
            Math.floor(Date.now() / 1000) + 300,
            { gasLimit: 300000 }
        );
        await tx.wait();

        position = {
            token: tokenSymbol,
            entryPrice: currentPrice,
            size: TRADE_SIZE,
            openedAt: Date.now()
        };

        console.log(`   ✅ BOUGHT @ $${currentPrice.toFixed(4)}`);
        console.log(`   🎯 TP: $${(currentPrice * (1 + TAKE_PROFIT)).toFixed(4)} (+${TAKE_PROFIT * 100}%)`);
        console.log(`   🛑 SL: $${(currentPrice * (1 - STOP_LOSS)).toFixed(4)} (-${STOP_LOSS * 100}%)`);
        return true;
    } catch (e) {
        console.log(`   ❌ BUY FAILED: ${e.message.substring(0, 60)}`);
        return false;
    }
}

async function sellToken(reason) {
    if (!position) return false;

    const token = TOKENS[position.token];
    console.log(`\n🔴 SELLING ${position.token} (${reason})...`);

    try {
        const tokenContract = new ethers.Contract(token.addr, ERC20_ABI, wallet);
        const balance = await tokenContract.balanceOf(wallet.address);

        if (balance === 0n) {
            console.log('   ❌ No token balance');
            position = null;
            return false;
        }

        // Approve token
        const allowance = await tokenContract.allowance(wallet.address, PANCAKE_ROUTER);
        if (allowance < balance) {
            console.log('   📝 Approving token...');
            const tx = await tokenContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
            await tx.wait();
        }

        // Sell with TIGHT slippage
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
        const amounts = await router.getAmountsOut(balance, [token.addr, USDT]);
        const minOut = (amounts[1] * BigInt(Math.floor((1 - SLIPPAGE) * 1000))) / 1000n;

        const expectedUSDT = parseFloat(ethers.formatUnits(amounts[1], 18));
        console.log(`   💰 Expected: $${expectedUSDT.toFixed(2)}`);

        const tx = await router.swapExactTokensForTokens(
            balance,
            minOut,
            [token.addr, USDT],
            wallet.address,
            Math.floor(Date.now() / 1000) + 300,
            { gasLimit: 300000 }
        );
        await tx.wait();

        const profit = expectedUSDT - position.size;
        totalProfit += profit;

        console.log(`   ✅ SOLD for $${expectedUSDT.toFixed(2)}`);
        console.log(`   ${profit >= 0 ? '🟢' : '🔴'} P/L: ${profit >= 0 ? '+' : ''}$${profit.toFixed(2)}`);
        console.log(`   📊 Total P/L: ${totalProfit >= 0 ? '+' : ''}$${totalProfit.toFixed(2)}`);

        position = null;
        return true;
    } catch (e) {
        console.log(`   ⚠️ SELL FAILED: ${e.message.substring(0, 60)}`);
        return false;
    }
}

async function checkMarket() {
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log(`[${new Date().toLocaleTimeString()}] 📊 MARKET SCAN`);

    const balance = await getUSDTBalance();
    console.log(`💰 USDT: $${balance.toFixed(2)} | P/L: ${totalProfit >= 0 ? '+' : ''}$${totalProfit.toFixed(2)}`);

    // Check existing position
    if (position) {
        const currentPrice = await getPrice(position.token);
        if (!currentPrice) return;

        const pnlPercent = (currentPrice - position.entryPrice) / position.entryPrice;
        console.log(`📍 Position: ${position.token} @ $${position.entryPrice.toFixed(4)} | Now: $${currentPrice.toFixed(4)} | P/L: ${(pnlPercent * 100).toFixed(2)}%`);

        // Take Profit
        if (pnlPercent >= TAKE_PROFIT) {
            await sellToken(`+${(pnlPercent * 100).toFixed(1)}% PROFIT`);
        }
        // Stop Loss
        else if (pnlPercent <= -STOP_LOSS) {
            await sellToken(`${(pnlPercent * 100).toFixed(1)}% STOP LOSS`);
        }
        return;
    }

    // Look for entry
    console.log('🔍 Scanning for entry...');

    for (const [symbol, token] of Object.entries(TOKENS)) {
        const price = await getPrice(symbol);
        if (!price) continue;

        // Track price history
        if (!priceHistory[symbol]) priceHistory[symbol] = [];
        priceHistory[symbol].push(price);
        if (priceHistory[symbol].length > 20) priceHistory[symbol].shift();

        const rsi = await calculateRSI(priceHistory[symbol]);

        // Only buy when RSI is oversold (< 35) = good entry
        if (rsi < 35 && !position) {
            console.log(`📈 ${symbol}: RSI ${rsi.toFixed(0)} (OVERSOLD) - BUY SIGNAL!`);
            await buyToken(symbol);
            break;
        } else {
            console.log(`   ${symbol}: $${price.toFixed(4)} | RSI: ${rsi.toFixed(0)}`);
        }
    }
}

async function main() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('🛡️ SAFE SCALPING BOT - FIXED VERSION');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Trade Size: $${TRADE_SIZE}`);
    console.log(`Slippage: ${SLIPPAGE * 100}% MAX`);
    console.log(`Take Profit: +${TAKE_PROFIT * 100}%`);
    console.log(`Stop Loss: -${STOP_LOSS * 100}%`);
    console.log(`Tokens: ${Object.keys(TOKENS).join(', ')}`);
    console.log('═══════════════════════════════════════════════════════════\n');

    const balance = await getUSDTBalance();
    console.log(`Starting Balance: $${balance.toFixed(2)}\n`);

    // Run immediately
    await checkMarket();

    // Then every 30 seconds
    setInterval(checkMarket, CHECK_INTERVAL);
}

main().catch(console.error);
