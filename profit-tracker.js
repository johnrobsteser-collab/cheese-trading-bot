/**
 * 📈 PROFIT TRACKER - Monitor tokens and alert for profit targets
 * 
 * Bot is STOPPED - This just monitors prices for sell opportunities
 * Will sell tokens when 5%+ profit is achieved
 */

const { ethers } = require('ethers');
const config = require('./production/config.js');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org');
const wallet = new ethers.Wallet(config.WALLET_KEY, provider);

const PANCAKE_ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const USDT = '0x55d398326f99059fF775485246999027B3197955';

// Entry prices (what we paid)
const POSITIONS = {
    DOT: { addr: '0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402', decimals: 18, entryPrice: 4.54, amount: 11.02 },
    XRP: { addr: '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE', decimals: 18, entryPrice: 2.10, amount: 23.79 },
    LTC: { addr: '0x4338665CBB7B2485A8855A139b75D5e34AB0DB94', decimals: 18, entryPrice: 88.66, amount: 0.564 },
    WBNB: { addr: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18, entryPrice: 700, amount: 0.059 }
};

const PROFIT_TARGET = 5; // 5% profit target
const CHECK_INTERVAL = 60000; // Check every minute

const ROUTER_ABI = [
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)',
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)'
];

const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function allowance(address owner, address spender) view returns (uint256)'
];

async function getPrice(tokenAddr, decimals) {
    try {
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, provider);
        const amounts = await router.getAmountsOut(ethers.parseUnits('100', 18), [USDT, tokenAddr]);
        const tokenAmount = parseFloat(ethers.formatUnits(amounts[1], decimals));
        return 100 / tokenAmount;
    } catch { return null; }
}

async function sellToken(symbol, token) {
    console.log(`\n🔄 SELLING ${symbol} for profit...`);

    const tokenContract = new ethers.Contract(token.addr, ERC20_ABI, wallet);
    const balance = await tokenContract.balanceOf(wallet.address);

    if (balance === 0n) {
        console.log(`   ❌ No ${symbol} balance to sell`);
        return false;
    }

    // Check/set allowance
    const allowance = await tokenContract.allowance(wallet.address, PANCAKE_ROUTER);
    if (allowance < balance) {
        console.log('   📝 Approving token...');
        const tx = await tokenContract.approve(PANCAKE_ROUTER, ethers.MaxUint256, { gasLimit: 100000 });
        await tx.wait();
    }

    // Sell with TIGHT slippage (1% max)
    const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
    const amounts = await router.getAmountsOut(balance, [token.addr, USDT]);
    const minOut = (amounts[1] * 99n) / 100n; // 1% SLIPPAGE MAX (FIXED!)

    console.log(`   💰 Expected: $${parseFloat(ethers.formatUnits(amounts[1], 18)).toFixed(2)}`);
    console.log(`   📉 Min accept: $${parseFloat(ethers.formatUnits(minOut, 18)).toFixed(2)} (1% slippage)`);

    try {
        const tx = await router.swapExactTokensForTokens(
            balance,
            minOut,
            [token.addr, USDT],
            wallet.address,
            Math.floor(Date.now() / 1000) + 600,
            { gasLimit: 300000 }
        );
        await tx.wait();
        console.log(`   ✅ SOLD ${symbol} successfully!`);
        return true;
    } catch (e) {
        console.log(`   ⚠️ Sell failed (slippage too high): ${e.message.substring(0, 50)}`);
        return false;
    }
}

async function checkPositions() {
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log(`[${new Date().toLocaleTimeString()}] 📊 PROFIT TRACKER`);
    console.log('═══════════════════════════════════════════════════════════');

    for (const [symbol, token] of Object.entries(POSITIONS)) {
        const currentPrice = await getPrice(token.addr, token.decimals);
        if (!currentPrice) continue;

        const pnlPercent = ((currentPrice - token.entryPrice) / token.entryPrice) * 100;
        const currentValue = token.amount * currentPrice;
        const entryValue = token.amount * token.entryPrice;
        const pnlUsd = currentValue - entryValue;

        const status = pnlPercent >= PROFIT_TARGET ? '🟢 SELL!' : pnlPercent >= 0 ? '🟡 HOLD' : '🔴 WAIT';

        console.log(`${symbol}: $${currentPrice.toFixed(2)} | P/L: ${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(1)}% (${pnlUsd >= 0 ? '+' : ''}$${pnlUsd.toFixed(2)}) | ${status}`);

        // AUTO-SELL at profit target
        if (pnlPercent >= PROFIT_TARGET) {
            console.log(`\n🎯 ${symbol} HIT ${PROFIT_TARGET}% PROFIT TARGET!`);
            await sellToken(symbol, token);
        }
    }
}

async function main() {
    console.log('🎯 PROFIT TRACKER STARTED');
    console.log(`Target: ${PROFIT_TARGET}% profit before selling`);
    console.log('Bot is STOPPED - Only monitoring and selling at profit\n');
    console.log('Slippage: 1% MAX (FIXED)\n');

    // Check immediately
    await checkPositions();

    // Then check every minute
    setInterval(checkPositions, CHECK_INTERVAL);
}

main().catch(console.error);
