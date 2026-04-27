/**
 * MACD Agent - Moving Average Convergence Divergence
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class MACDAgent {
    constructor() {
        this.fastPeriod = 12;
        this.slowPeriod = 26;
        this.signalPeriod = 9;
    }

    // Calculate EMA
    calculateEMA(prices, period) {
        if (prices.length === 0) return 0;

        const multiplier = 2 / (period + 1);
        let ema = prices[0];

        for (let i = 1; i < prices.length; i++) {
            ema = (prices[i] - ema) * multiplier + ema;
        }

        return ema;
    }

    // Calculate MACD values
    calculateMACD(prices) {
        if (prices.length < this.slowPeriod) {
            return { macd: 0, signal: 0, histogram: 0 };
        }

        const fastEMA = this.calculateEMA(prices, this.fastPeriod);
        const slowEMA = this.calculateEMA(prices, this.slowPeriod);
        const macdLine = fastEMA - slowEMA;

        // Calculate signal line (EMA of MACD)
        const macdValues = [];
        for (let i = this.slowPeriod; i <= prices.length; i++) {
            const slice = prices.slice(0, i);
            const fast = this.calculateEMA(slice, this.fastPeriod);
            const slow = this.calculateEMA(slice, this.slowPeriod);
            macdValues.push(fast - slow);
        }

        const signalLine = this.calculateEMA(macdValues, this.signalPeriod);
        const histogram = macdLine - signalLine;

        return { macd: macdLine, signal: signalLine, histogram };
    }

    // Analyze and return trading signal
    async analyze(candlesticks) {
        const prices = candlesticks.map(c => c.close || c);
        const { macd, signal, histogram } = this.calculateMACD(prices);

        let tradeSignal = 'hold';
        let confidence = 0.5;
        let reason = '';

        // Bullish: MACD crosses above signal
        if (histogram > 0 && macd > signal) {
            tradeSignal = 'buy';
            confidence = 0.6 + Math.min(Math.abs(histogram) * 10, 0.3);
            reason = `MACD bullish crossover (${histogram.toFixed(4)})`;
        }
        // Bearish: MACD crosses below signal
        else if (histogram < 0 && macd < signal) {
            tradeSignal = 'sell';
            confidence = 0.6 + Math.min(Math.abs(histogram) * 10, 0.3);
            reason = `MACD bearish crossover (${histogram.toFixed(4)})`;
        } else {
            reason = `MACD neutral (${histogram.toFixed(4)})`;
        }

        return {
            signal: tradeSignal,
            confidence: Math.min(confidence, 0.95),
            macd,
            signalLine: signal,
            histogram,
            reason
        };
    }
}

module.exports = MACDAgent;
