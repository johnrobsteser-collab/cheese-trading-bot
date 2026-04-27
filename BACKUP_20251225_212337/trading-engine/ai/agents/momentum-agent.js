/**
 * Momentum Agent - Price Momentum Analysis
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class MomentumAgent {
    constructor() {
        this.shortPeriod = 5;
        this.longPeriod = 14;
    }

    // Calculate Rate of Change (ROC)
    calculateROC(prices, period) {
        if (prices.length < period + 1) return 0;
        const current = prices[prices.length - 1];
        const past = prices[prices.length - 1 - period];
        return ((current - past) / past) * 100;
    }

    // Calculate momentum score
    calculateMomentumScore(prices) {
        const shortROC = this.calculateROC(prices, this.shortPeriod);
        const longROC = this.calculateROC(prices, this.longPeriod);

        // Weighted momentum score
        return shortROC * 0.6 + longROC * 0.4;
    }

    // Analyze momentum
    async analyze(candlesticks) {
        const prices = candlesticks.map(c => c.close || c);

        if (prices.length < this.longPeriod + 1) {
            return { signal: 'hold', confidence: 0.5, reason: 'Insufficient data' };
        }

        const momentumScore = this.calculateMomentumScore(prices);
        const shortROC = this.calculateROC(prices, this.shortPeriod);
        const longROC = this.calculateROC(prices, this.longPeriod);

        let signal = 'hold';
        let confidence = 0.5;
        let reason = '';

        // Strong positive momentum
        if (momentumScore > 3 && shortROC > longROC) {
            signal = 'buy';
            confidence = 0.6 + Math.min(momentumScore / 30, 0.3);
            reason = `Strong bullish momentum (${momentumScore.toFixed(1)}%)`;
        }
        // Strong negative momentum
        else if (momentumScore < -3 && shortROC < longROC) {
            signal = 'sell';
            confidence = 0.6 + Math.min(Math.abs(momentumScore) / 30, 0.3);
            reason = `Strong bearish momentum (${momentumScore.toFixed(1)}%)`;
        }
        // Momentum divergence (potential reversal)
        else if (shortROC > 2 && longROC < -2) {
            signal = 'buy';
            confidence = 0.65;
            reason = 'Momentum reversal signal (short-term gaining)';
        } else if (shortROC < -2 && longROC > 2) {
            signal = 'sell';
            confidence = 0.65;
            reason = 'Momentum reversal signal (short-term losing)';
        } else {
            reason = `Neutral momentum (${momentumScore.toFixed(1)}%)`;
        }

        return {
            signal,
            confidence: Math.min(confidence, 0.95),
            momentumScore,
            shortROC,
            longROC,
            reason
        };
    }
}

module.exports = MomentumAgent;
