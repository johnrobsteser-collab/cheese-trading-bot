/**
 * RSI Agent - Relative Strength Index Analysis
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class RSIAgent {
    constructor() {
        this.period = 14;
        this.overbought = 70;
        this.oversold = 30;
    }

    // Calculate RSI from price data
    calculateRSI(prices) {
        if (prices.length < this.period + 1) {
            return 50; // Not enough data
        }

        let gains = 0;
        let losses = 0;

        // Calculate initial average gain/loss
        for (let i = 1; i <= this.period; i++) {
            const change = prices[i] - prices[i - 1];
            if (change > 0) gains += change;
            else losses += Math.abs(change);
        }

        let avgGain = gains / this.period;
        let avgLoss = losses / this.period;

        // Smooth RSI calculation for remaining periods
        for (let i = this.period + 1; i < prices.length; i++) {
            const change = prices[i] - prices[i - 1];
            if (change > 0) {
                avgGain = (avgGain * (this.period - 1) + change) / this.period;
                avgLoss = (avgLoss * (this.period - 1)) / this.period;
            } else {
                avgGain = (avgGain * (this.period - 1)) / this.period;
                avgLoss = (avgLoss * (this.period - 1) + Math.abs(change)) / this.period;
            }
        }

        if (avgLoss === 0) return 100;
        const rs = avgGain / avgLoss;
        return 100 - (100 / (1 + rs));
    }

    // Analyze and return trading signal
    async analyze(candlesticks) {
        const prices = candlesticks.map(c => c.close || c);
        const rsi = this.calculateRSI(prices);

        let signal = 'hold';
        let confidence = 0.5;
        let reason = '';

        if (rsi <= this.oversold) {
            signal = 'buy';
            confidence = 0.6 + (this.oversold - rsi) / 100;
            reason = `RSI oversold at ${rsi.toFixed(1)}`;
        } else if (rsi >= this.overbought) {
            signal = 'sell';
            confidence = 0.6 + (rsi - this.overbought) / 100;
            reason = `RSI overbought at ${rsi.toFixed(1)}`;
        } else {
            reason = `RSI neutral at ${rsi.toFixed(1)}`;
        }

        return {
            signal,
            confidence: Math.min(confidence, 0.95),
            rsi,
            reason
        };
    }
}

module.exports = RSIAgent;
