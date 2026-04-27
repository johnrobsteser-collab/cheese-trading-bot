const fs = require('fs');

const trades = JSON.parse(fs.readFileSync('./trades.json', 'utf8'));

let totalLoss = 0;
let totalGas = 0;
let tradeCount = 0;

console.log("--- LOSS ANALYSIS ---");

trades.positions.forEach(p => {
    if (p.status === 'closed') {
        tradeCount++;
        const profit = p.profitUSD;
        totalLoss += profit;

        // Est gas (Buy + Sell). 
        // Logic: totalCost = amountUSD + buyGas. 
        // So buyGas = totalCost - amountUSD.
        const buyGas = p.totalCost - p.amountUSD;

        // We don't distinctly store sellGas in the position object usually, 
        // but we can infer or estimate. Let's assume similar to buyGas.
        const estSellGas = buyGas;
        const totalTradeGas = buyGas + estSellGas;

        totalGas += totalTradeGas;

        // Price Change %
        const priceChange = ((p.exitPrice - p.entryPrice) / p.entryPrice) * 100;

        console.log(`[${p.symbol}] Invested: $${p.amountUSD.toFixed(2)} | Profit: $${profit.toFixed(2)}`);
        console.log(`    Price Change: ${priceChange.toFixed(2)}% | Est Fees: $${totalTradeGas.toFixed(2)}`);
        console.log(`    Fee Impact: ${((totalTradeGas / p.amountUSD) * 100).toFixed(1)}% of capital`);

        if (priceChange > -1 && profit < -0.5) {
            console.log("    => CRITICAL: Price didn't drop much, but Fees killed it.");
        }
        console.log("-");
    }
});

console.log("--- SUMMARY ---");
console.log(`Total Closed Trades: ${tradeCount}`);
console.log(`Total Net PnL: $${totalLoss.toFixed(2)}`);
console.log(`Total Est Gas Fees: $${totalGas.toFixed(2)}`);
console.log(`% of Loss due to Fees: ${Math.abs((totalGas / totalLoss) * 100).toFixed(1)}%`);

if (tradeCount > 0 && (totalGas / Math.abs(totalLoss)) > 0.5) {
    console.log("\nCONCLUSION: GAS FEES are the primary killer. Trade sizes are too small.");
}
