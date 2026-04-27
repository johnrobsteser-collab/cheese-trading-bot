/**
 * COMPLETE WALLET REPORT
 * Shows all balances, positions, and total value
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
    'function symbol() view returns (string)'
];

async function getCompleteReport() {
    console.log('📊 COMPLETE WALLET REPORT\n');
    console.log('═'.repeat(60));
    console.log(`Wallet: ${wallet.address}`);
    console.log('═'.repeat(60));

    // Connect bot
    await bot.connectWalletDirect(WALLET_KEY);
    bot.loadTrades();

    let totalValueUSD = 0;

    // 1. Check USDT balance
    console.log('\n💵 LIQUID BALANCES:\n');

    const usdtContract = new ethers.Contract(
        '0x55d398326f99059fF775485246999027B3197955',
        ERC20_ABI,
        provider
    );

    const usdtBalance = await usdtContract.balanceOf(wallet.address);
    const usdtDecimals = await usdtContract.decimals();
    const usdtAmount = parseFloat(ethers.formatUnits(usdtBalance, 6));  // USDT = 6 decimals

    console.log(`  USDT: ${usdtAmount.toFixed(2)} ($${usdtAmount.toFixed(2)})`);
    totalValueUSD += usdtAmount;

    // 2. Check BNB balance
    const bnbBalance = await provider.getBalance(wallet.address);
    const bnbAmount = parseFloat(ethers.formatEther(bnbBalance));
    const bnbPrice = 835; // Approximate
    const bnbValueUSD = bnbAmount * bnbPrice;

    console.log(`  BNB:  ${bnbAmount.toFixed(4)} ($${bnbValueUSD.toFixed(2)})`);
    totalValueUSD += bnbValueUSD;

    // 3. Check open positions
    const openPositions = bot.positions.filter(p => p.status === 'open');

    console.log('\n📈 OPEN POSITIONS:\n');

    if (openPositions.length === 0) {
        console.log('  No open positions');
    } else {
        let totalPositionValue = 0;
        let totalPositionCost = 0;

        for (const position of openPositions) {
            try {
                // Get current price
                const priceData = await bot.getMarketPrice(position.symbol);

                if (priceData) {
                    const currentPrice = priceData.price;
                    const entryPrice = position.entryPrice;
                    const amountUSD = position.amountUSD;
                    const tokens = amountUSD / entryPrice;
                    const currentValue = tokens * currentPrice;
                    const priceChange = ((currentPrice - entryPrice) / entryPrice) * 100;
                    const pnl = currentValue - position.totalCost;
                    const pnlPercent = (pnl / position.totalCost) * 100;

                    console.log(`  ${position.symbol}:`);
                    console.log(`    Entry: $${entryPrice.toFixed(2)} | Current: $${currentPrice.toFixed(2)} (${priceChange >= 0 ? '+' : ''}${priceChange.toFixed(2)}%)`);
                    console.log(`    Tokens: ${tokens.toFixed(6)}`);
                    console.log(`    Cost: $${position.totalCost.toFixed(2)} | Value: $${currentValue.toFixed(2)}`);
                    console.log(`    P/L: $${pnl.toFixed(2)} (${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(2)}%)`);
                    console.log(`    Opened: ${new Date(position.openedAt).toLocaleString()}`);
                    console.log('');

                    totalPositionValue += currentValue;
                    totalPositionCost += position.totalCost;
                }
            } catch (err) {
                console.log(`  ${position.symbol}: Error fetching price`);
            }
        }

        const totalPositionPnL = totalPositionValue - totalPositionCost;
        const totalPositionPnLPercent = (totalPositionPnL / totalPositionCost) * 100;

        console.log('  ' + '─'.repeat(50));
        console.log(`  Total Positions Cost: $${totalPositionCost.toFixed(2)}`);
        console.log(`  Total Positions Value: $${totalPositionValue.toFixed(2)}`);
        console.log(`  Total Positions P/L: $${totalPositionPnL.toFixed(2)} (${totalPositionPnLPercent >= 0 ? '+' : ''}${totalPositionPnLPercent.toFixed(2)}%)`);

        totalValueUSD += totalPositionValue;
    }

    // 4. Summary
    console.log('\n' + '═'.repeat(60));
    console.log('💰 TOTAL PORTFOLIO VALUE\n');
    console.log(`  Liquid (USDT + BNB): $${(usdtAmount + bnbValueUSD).toFixed(2)}`);
    console.log(`  Open Positions: ${openPositions.length} positions`);
    console.log(`  \n  🎯 TOTAL ASSETS: $${totalValueUSD.toFixed(2)}`);
    console.log('═'.repeat(60));

    process.exit(0);
}

getCompleteReport().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
});
