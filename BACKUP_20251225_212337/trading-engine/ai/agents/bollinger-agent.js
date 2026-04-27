/**
 * Bollinger Bands Agent - Volatility Analysis
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class BollingerAgent {
    constructor() {
        this.period = 20;
        this.stdDevMultiplier = 2;
    }

    // Calculate Simple Moving Average
    calculateSMA(prices, period) {
        if (prices.length < period) return prices[prices.length - 1] || 0;
        const slice = prices.slice(-period);
        return slice.reduce((a, b) => a + b, 0) / period;
    }

    // Calculate Standard Deviation
    calculateStdDev(prices, period) {
        if (prices.length < period) return 0;
        const slice = prices.slice(-period);
        const mean = slice.reduce((a, b) => a + b, 0) / period;
        const squaredDiffs = slice.map(p => Math.pow(p - mean, 2));
        return Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / period);
    }

    // Calculate Bollinger Bands
    calculateBands(prices) {
        const sma = this.calculateSMA(prices, this.period);
        const stdDev = this.calculateStdDev(prices, this.period);

        return {
            middle: sma,
            upper: sma + (stdDev * this.stdDevMultiplier),
            lower: sma - (stdDev * this.stdDevMultiplier),
            bandwidth: ((sma + stdDev * 2) - (sma - stdDev * 2)) / sma * 100
        };
    }

    // Analyze and return trading signal
    async analyze(candlesticks) {
        const prices = candlesticks.map(c => c.close || c);

        if (prices.length < this.period) {
            return { signal: 'hold', confidence: 0.5, reason: 'Insufficient data' };
        }

        const currentPrice = prices[prices.length - 1];
        const bands = this.calculateBands(prices);

        let signal = 'hold';
        let confidence = 0.5;
        let reason = '';

        // Price below lower band = oversold, potential buy
        if (currentPrice <= bands.lower) {
            signal = 'buy';
            const percentBelow = (bands.lower - currentPrice) / bands.lower * 100;
            confidence = 0.65 + Math.min(percentBelow / 20, 0.25);
            reason = `Price below lower band (oversold)`;
        }
        // Price above upper band = overbought, potential sell
        else if (currentPrice >= bands.upper) {
            signal = 'sell';
            const percentAbove = (currentPrice - bands.upper) / bands.upper * 100;
            confidence = 0.65 + Math.min(percentAbove / 20, 0.25);
            reason = `Price above upper band (overbought)`;
        }
        // Bandwidth squeeze = potential breakout coming
        else if (bands.bandwidth < 5) {
            reason = `Bollinger squeeze - breakout imminent`;
        } else {
            reason = `Price within bands (neutral)`;
        }

        return {
            signal,
            confidence: Math.min(confidence, 0.95),
            bands,
            currentPrice,
            reason
        };
    }
}

module.exports = BollingerAgent;
