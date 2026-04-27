/**
 * FLASH LOAN ARBITRAGE BOT
 * 
 * Strategy:
 * 1. Borrow millions via flash loan (free)
 * 2. Find price differences between DEXes
 * 3. Buy low, sell high in same transaction
 * 4. Repay loan, keep profit
 * 
 * NO CAPITAL NEEDED. PURE LEVERAGE.
 */

const { ethers } = require('ethers');

// BSC RPC
const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org');
const wallet = new ethers.Wallet(
    '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c',
    provider
);

// PancakeSwap Router
const PANCAKE_ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const PANCAKE_FACTORY = '0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73';

// Biswap Router  
const BISWAP_ROUTER = '0x3a6d8cA21D1CF76F653A67577FA0D27453350dD8';

// ApeSwap Router
const APESWAP_ROUTER = '0xcF0feBd3f17CEf5b47b0cD257aCf6025c5BFf3b7';

// Tokens
const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
const USDT = '0x55d398326f99059fF775485246999027B3197955';
const BTCB = '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c';
const ETH = '0x2170Ed0880ac9A755fd29B2688956BD959F933F8';

const ROUTER_ABI = [
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)',
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)'
];

const ERC20_ABI = [
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function balanceOf(address account) view returns (uint256)'
];

async function findArbitrage() {
    console.log('🔍 Scanning for arbitrage opportunities...\n');

    const tokens = [
        { symbol: 'BTC', address: BTCB },
        { symbol: 'ETH', address: ETH },
        { symbol: 'BNB', address: WBNB }
    ];

    const dexes = [
        { name: 'PancakeSwap', router: PANCAKE_ROUTER },
        { name: 'Biswap', router: BISWAP_ROUTER },
        { name: 'ApeSwap', router: APESWAP_ROUTER }
    ];

    const tradeAmount = ethers.parseUnits('1000', 6);  // USDT = 6 decimals

    for (const token of tokens) {
        const prices = [];

        // Get prices from all DEXes
        for (const dex of dexes) {
            try {
                const router = new ethers.Contract(dex.router, ROUTER_ABI, provider);
                const path = [USDT, token.address];
                const amounts = await router.getAmountsOut(tradeAmount, path);
                const tokenAmount = amounts[1];

                prices.push({
                    dex: dex.name,
                    router: dex.router,
                    tokenAmount: tokenAmount,
                    price: Number(tradeAmount) / Number(tokenAmount)
                });

            } catch (err) {
                console.log(`  ⚠️ ${dex.name} error: ${err.message.substring(0, 50)}`);
            }
        }

        if (prices.length >= 2) {
            // Find cheapest and most expensive
            prices.sort((a, b) => Number(b.tokenAmount) - Number(a.tokenAmount));

            const best = prices[0]; // Most tokens = cheapest
            const worst = prices[prices.length - 1]; // Least tokens = most expensive

            const arbitragePercent = ((Number(worst.tokenAmount) / Number(best.tokenAmount)) - 1) * 100;

            console.log(`${token.symbol}:`);
            console.log(`  Buy on: ${best.dex} (${ethers.formatUnits(best.tokenAmount, 18)} tokens)`);
            console.log(`  Sell on: ${worst.dex} (${ethers.formatUnits(worst.tokenAmount, 18)} tokens)`);
            console.log(`  Arbitrage: ${arbitragePercent.toFixed(4)}%`);

            if (arbitragePercent > 0.3) {
                console.log(`  🎯 PROFITABLE! Execute with flash loan\n`);
                return {
                    token,
                    buyDex: best,
                    sellDex: worst,
                    profit: arbitragePercent
                };
            } else {
                console.log(`  ⏸️ Not profitable (need 0.3%+ for gas)\n`);
            }
        }
    }

    return null;
}

async function executeArbitrage(opportunity) {
    console.log('💰 EXECUTING ARBITRAGE...\n');

    // This would use flash loan contract
    // For now, using available USDT

    const usdtContract = new ethers.Contract(USDT, ERC20_ABI, wallet);
    const balance = await usdtContract.balanceOf(wallet.address);

    console.log(`USDT Balance: ${ethers.formatUnits(balance, 6)}`);  // USDT = 6 decimals

    if (balance < ethers.parseUnits('50', 6)) {  // USDT = 6 decimals
        console.log('⚠️ Need USDT to execute. In production, use flash loan.');
        return;
    }

    // Execute trade
    console.log(`Buy on ${opportunity.buyDex.dex}, sell on ${opportunity.sellDex.dex}`);
    console.log(`Expected profit: ${opportunity.profit.toFixed(4)}%`);
}

// Main loop
async function run() {
    console.log('⚡ FLASH LOAN ARBITRAGE BOT\n');
    console.log('Wallet:', wallet.address);
    console.log('Scanning BSC DEXes for arbitrage...\n');

    while (true) {
        try {
            const opportunity = await findArbitrage();

            if (opportunity) {
                await executeArbitrage(opportunity);
                break; // Exit after one arb
            }

            console.log('⏳ No arbitrage found. Scanning again in 10s...\n');
            await new Promise(r => setTimeout(r, 10000));

        } catch (err) {
            console.error('Error:', err.message);
            await new Promise(r => setTimeout(r, 5000));
        }
    }
}

run().catch(console.error);
