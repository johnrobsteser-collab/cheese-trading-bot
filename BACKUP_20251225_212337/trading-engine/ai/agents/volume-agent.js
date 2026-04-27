/**
 * Volume Profile Agent - Volume Analysis
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class VolumeAgent {
    constructor() {
        this.lookbackPeriod = 20;
    }

    // Calculate average volume
    calculateAverageVolume(volumes) {
        if (volumes.length === 0) return 0;
        return volumes.reduce((a, b) => a + b, 0) / volumes.length;
    }

    // Analyze volume profile
    async analyze(candlesticks) {
        if (candlesticks.length < 2) {
            return { signal: 'hold', confidence: 0.5, reason: 'Insufficient data' };
        }

        const volumes = candlesticks.map(c => c.volume || 0);
        const prices = candlesticks.map(c => c.close || c);

        const currentVolume = volumes[volumes.length - 1];
        const avgVolume = this.calculateAverageVolume(volumes.slice(-this.lookbackPeriod, -1));

        const priceChange = prices.length >= 2 ?
            (prices[prices.length - 1] - prices[prices.length - 2]) / prices[prices.length - 2] : 0;

        const volumeRatio = avgVolume > 0 ? currentVolume / avgVolume : 1;

        let signal = 'hold';
        let confidence = 0.5;
        let reason = '';

        // High volume with price increase = bullish
        if (volumeRatio > 1.5 && priceChange > 0) {
            signal = 'buy';
            confidence = 0.6 + Math.min(volumeRatio / 10, 0.3);
            reason = `High volume surge (${volumeRatio.toFixed(1)}x) with price up`;
        }
        // High volume with price decrease = bearish
        else if (volumeRatio > 1.5 && priceChange < 0) {
            signal = 'sell';
            confidence = 0.6 + Math.min(volumeRatio / 10, 0.3);
            reason = `High volume surge (${volumeRatio.toFixed(1)}x) with price down`;
        }
        // Low volume = weak move, be cautious
        else if (volumeRatio < 0.5) {
            reason = `Low volume (${volumeRatio.toFixed(1)}x) - weak conviction`;
        } else {
            reason = `Normal volume (${volumeRatio.toFixed(1)}x avg)`;
        }

        return {
            signal,
            confidence: Math.min(confidence, 0.95),
            volumeRatio,
            currentVolume,
            avgVolume,
            reason
        };
    }
}

module.exports = VolumeAgent;
