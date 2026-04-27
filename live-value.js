/**
 * REAL-TIME WALLET VALUE TRACKER
 * Updates every 10 seconds with live prices
 */

const { ethers } = require('ethers');
const AdvancedTradingBot = require('./trading-engine/bot');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';
const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org');
const wallet = new ethers.Wallet(WALLET_KEY, provider);
const bot = new AdvancedTradingBot({ enableAI: false });

const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function decimals() view returns (uint8)',
];

let previousTotal = 0;

async function getLiveValue() {
    try {
        console.clear();
        console.log('🔴 LIVE WALLET VALUE - Auto-updating every 10s');
        console.log('═══════════════════════════════════════════════════════\n');
        console.log(`⏰ ${new Date().toLocaleTimeString()}`);
        console.log(`📍 Wallet: ${wallet.address}\n`);

        let totalValueUSD = 0;

        // Get USDT balance
        const usdtContract = new ethers.Contract(
            '0x55d398326f99059fF775485246999027B3197955',
            ERC20_ABI,
            provider
        );
        const usdtBalance = await usdtContract.balanceOf(wallet.address);
        const usdtAmount = parseFloat(ethers.formatUnits(usdtBalance, 6));  // USDT = 6 decimals

        // Get BNB balance
        const bnbBalance = await provider.getBalance(wallet.address);
        const bnbAmount = parseFloat(ethers.formatEther(bnbBalance));

        // Get BNB price
        const bnbPriceData = await bot.getMarketPrice('BNB');
        const bnbPrice = bnbPriceData ? bnbPriceData.price : 835;
        const bnbValueUSD = bnbAmount * bnbPrice;

        console.log('💵 LIQUID ASSETS:');
        console.log(`   USDT:  $${usdtAmount.toFixed(2)}`);
        console.log(`   BNB:   ${bnbAmount.toFixed(4)} × $${bnbPrice.toFixed(2)} = $${bnbValueUSD.toFixed(2)}`);
        console.log(`   Total: $${(usdtAmount + bnbValueUSD).toFixed(2)}\n`);

        totalValueUSD += usdtAmount + bnbValueUSD;

        // Get positions
        bot.loadTrades();
        const openPositions = bot.positions.filter(p => p.status === 'open');

        console.log('📈 OPEN POSITIONS:');

        if (openPositions.length === 0) {
            console.log('   No positions\n');
        } else {
            let totalPositionValue = 0;
            let totalPositionCost = 0;

            for (const position of openPositions) {
                try {
                    const priceData = await bot.getMarketPrice(position.symbol);

                    if (priceData) {
                        const currentPrice = priceData.price;
                        const tokens = position.amountUSD / position.entryPrice;
                        const currentValue = tokens * currentPrice;
                        const pnl = currentValue - position.totalCost;
                        const pnlPercent = (pnl / position.totalCost) * 100;
                        const priceChange = ((currentPrice - position.entryPrice) / position.entryPrice) * 100;

                        const pnlColor = pnl >= 0 ? '🟢' : '🔴';
                        const priceChangeColor = priceChange >= 0 ? '📈' : '📉';

                        console.log(`   ${position.symbol}: $${currentPrice.toFixed(2)} ${priceChangeColor} ${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}%`);
                        console.log(`      ${tokens.toFixed(6)} tokens × $${currentPrice.toFixed(2)} = $${currentValue.toFixed(2)}`);
                        console.log(`      ${pnlColor} P/L: $${pnl.toFixed(2)} (${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(2)}%)`);

                        totalPositionValue += currentValue;
                        totalPositionCost += position.totalCost;
                    }
                } catch (err) {
                    console.log(`   ${position.symbol}: Error fetching price`);
                }
            }

            const totalPnL = totalPositionValue - totalPositionCost;
            const totalPnLPercent = (totalPnL / totalPositionCost) * 100;

            console.log(`\n   Positions Summary:`);
            console.log(`      Cost:  $${totalPositionCost.toFixed(2)}`);
            console.log(`      Value: $${totalPositionValue.toFixed(2)}`);
            console.log(`      P/L:   $${totalPnL.toFixed(2)} (${totalPnLPercent >= 0 ? '+' : ''}${totalPnLPercent.toFixed(2)}%)\n`);

            totalValueUSD += totalPositionValue;
        }

        // Total
        const change = totalValueUSD - previousTotal;
        const changePer10s = previousTotal > 0 ? change : 0;

        console.log('═══════════════════════════════════════════════════════');
        console.log(`💰 TOTAL PORTFOLIO: $${totalValueUSD.toFixed(2)}`);

        if (previousTotal > 0) {
            const changeIcon = changePer10s >= 0 ? '🟢' : '🔴';
            console.log(`   ${changeIcon} Change (10s): ${changePer10s >= 0 ? '+' : ''}$${changePer10s.toFixed(2)}`);
        }

        console.log('═══════════════════════════════════════════════════════');
        console.log('\n⏳ Next update in 10 seconds... (Ctrl+C to stop)\n');

        previousTotal = totalValueUSD;

    } catch (err) {
        console.error('Error:', err.message);
    }
}

(async () => {
    try {
        await bot.connectWalletDirect(WALLET_KEY);

        // Initial update
        await getLiveValue();

        // Update every 10 seconds
        setInterval(getLiveValue, 10000);

    } catch (error) {
        console.error('FATAL:', error.message);
        process.exit(1);
    }
})();
