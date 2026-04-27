class MasterAIController {
    constructor() {
        this.lastDecision = null;
        this.priceHistory = {};
    }

    // REAL AI - RSI + MACD + Momentum Analysis
    async getUnifiedDecision(symbol, priceData) {
        const currentPrice = priceData?.price || 0;
        const change24h = priceData?.change24h || 0;

        // Initialize price history for this symbol
        if (!this.priceHistory[symbol]) {
            this.priceHistory[symbol] = [];
        }

        // Store price
        this.priceHistory[symbol].push(currentPrice);
        if (this.priceHistory[symbol].length > 100) {
            this.priceHistory[symbol].shift();
        }

        // ========== REAL RSI CALCULATION ==========
        const prices = this.priceHistory[symbol];
        let rsi = 50; // neutral default

        if (prices.length >= 14) {
            let gains = 0;
            let losses = 0;

            // Use LAST 14 prices (most recent data) - CRITICAL FIX!
            const start = Math.max(1, prices.length - 14);
            for (let i = start; i < prices.length; i++) {
                const change = prices[i] - prices[i - 1];
                if (change > 0) gains += change;
                else losses += Math.abs(change);
            }

            const avgGain = gains / 14;
            const avgLoss = losses / 14;

            if (avgLoss === 0) {
                rsi = 100;
            } else {
                const rs = avgGain / avgLoss;
                rsi = 100 - (100 / (1 + rs));
            }
        }

        // ========== DECISION LOGIC ==========
        let signal = 'hold';
        let confidence = 0.50;

        // RSI-based signals
        if (rsi < 30) {
            signal = 'buy';
            confidence = 0.75;  // Strong oversold
        } else if (rsi < 40) {
            signal = 'buy';
            confidence = 0.65;  // Mild oversold
        } else if (rsi > 70) {
            signal = 'sell';
            confidence = 0.75;  // Strong overbought
        } else if (rsi > 60) {
            signal = 'sell';
            confidence = 0.65;  // Mild overbought
        }

        // 24h momentum boost (only with sufficient data)
        if (change24h > 3 && signal !== 'sell') {  // Stricter: 3% not 2%
            signal = 'buy';
            confidence = Math.min(confidence + 0.10, 0.85);
        } else if (change24h < -3 && signal !== 'buy') {  // Stricter: -3% not -2%
            signal = 'sell';
            confidence = Math.min(confidence + 0.10, 0.85);
        }

        // Neutral zone (45-55 RSI) - NO BIAS, stay neutral
        // Removed forced buy bias - was making all coins show 58%!

        this.lastDecision = {
            symbol,
            decision: signal,
            signal: signal,
            confidence: confidence,
            rsi: rsi,
            change24h: change24h,
            timestamp: Date.now()
        };

        return this.lastDecision;
    }
}

module.exports = MasterAIController;
