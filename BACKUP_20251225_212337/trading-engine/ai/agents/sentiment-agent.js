/**
 * CHEESE Trading Bot - Free Sentiment Analyzer
 * Uses public APIs for crypto sentiment without requiring paid keys
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

const fetch = globalThis.fetch || require('node-fetch');

class SentimentAnalyzer {
    constructor() {
        this.cache = {};
        this.cacheTime = 5 * 60 * 1000; // 5 minute cache
    }

    // Get Fear & Greed Index (free API)
    async getFearGreedIndex() {
        try {
            const response = await fetch('https://api.alternative.me/fng/?limit=1');
            const data = await response.json();

            if (data.data && data.data[0]) {
                const fng = data.data[0];
                return {
                    value: parseInt(fng.value),
                    classification: fng.value_classification,
                    timestamp: fng.timestamp,
                    // Convert to 0-1 scale
                    score: parseInt(fng.value) / 100
                };
            }
            return null;
        } catch (error) {
            console.error('Fear & Greed fetch error:', error.message);
            return null;
        }
    }

    // Get trending coins from CoinGecko (free)
    async getTrendingCoins() {
        try {
            const response = await fetch('https://api.coingecko.com/api/v3/search/trending');
            const data = await response.json();

            if (data.coins) {
                return data.coins.map(c => ({
                    name: c.item.name,
                    symbol: c.item.symbol,
                    rank: c.item.market_cap_rank,
                    priceBtc: c.item.price_btc
                }));
            }
            return [];
        } catch (error) {
            console.error('Trending coins fetch error:', error.message);
            return [];
        }
    }

    // Analyze price momentum as sentiment proxy
    analyzePriceMomentum(priceChange24h, priceChange7d) {
        let score = 0.5; // Neutral baseline

        // Short-term momentum (24h)
        if (priceChange24h > 5) score += 0.15;
        else if (priceChange24h > 2) score += 0.1;
        else if (priceChange24h > 0) score += 0.05;
        else if (priceChange24h < -5) score -= 0.15;
        else if (priceChange24h < -2) score -= 0.1;
        else if (priceChange24h < 0) score -= 0.05;

        // Medium-term trend (7d)
        if (priceChange7d > 10) score += 0.1;
        else if (priceChange7d > 5) score += 0.05;
        else if (priceChange7d < -10) score -= 0.1;
        else if (priceChange7d < -5) score -= 0.05;

        return Math.max(0, Math.min(1, score));
    }

    // Generate combined sentiment signal
    async analyze(symbol) {
        try {
            console.log(`📰 Analyzing sentiment for ${symbol}...`);

            // Check cache
            const cacheKey = `sentiment_${symbol}`;
            if (this.cache[cacheKey] && Date.now() - this.cache[cacheKey].time < this.cacheTime) {
                return this.cache[cacheKey].data;
            }

            // Get Fear & Greed Index
            const fng = await this.getFearGreedIndex();

            // Get price data for momentum analysis
            const priceResponse = await fetch(
                `https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}USDT`
            );
            const priceData = await priceResponse.json();
            const priceChange24h = parseFloat(priceData.priceChangePercent || 0);

            // Calculate scores
            const fngScore = fng ? fng.score : 0.5;
            const momentumScore = this.analyzePriceMomentum(priceChange24h, 0);

            // Weighted combination
            const combinedScore = (fngScore * 0.4) + (momentumScore * 0.6);

            // Generate signal
            let signal = 'neutral';
            let confidence = 0;

            if (combinedScore > 0.65) {
                signal = 'bullish';
                confidence = (combinedScore - 0.5) * 2;
            } else if (combinedScore < 0.35) {
                signal = 'bearish';
                confidence = (0.5 - combinedScore) * 2;
            } else {
                confidence = 1 - Math.abs(combinedScore - 0.5) * 2;
            }

            const result = {
                symbol,
                signal,
                confidence,
                score: combinedScore,
                components: {
                    fearGreed: fng ? {
                        value: fng.value,
                        classification: fng.classification
                    } : null,
                    priceChange24h,
                    momentumScore
                },
                reason: this.generateReason(fng, priceChange24h, signal)
            };

            // Cache result
            this.cache[cacheKey] = { data: result, time: Date.now() };

            return result;
        } catch (error) {
            console.error('Sentiment analysis error:', error.message);
            return {
                symbol,
                signal: 'neutral',
                confidence: 0,
                score: 0.5,
                reason: 'Analysis unavailable'
            };
        }
    }

    // Generate human-readable reason
    generateReason(fng, priceChange, signal) {
        let reasons = [];

        if (fng) {
            if (fng.value < 25) reasons.push('Extreme Fear in market');
            else if (fng.value < 45) reasons.push('Fear in market');
            else if (fng.value > 75) reasons.push('Extreme Greed in market');
            else if (fng.value > 55) reasons.push('Greed in market');
        }

        if (priceChange > 5) reasons.push(`Strong momentum (+${priceChange.toFixed(1)}%)`);
        else if (priceChange < -5) reasons.push(`Weak momentum (${priceChange.toFixed(1)}%)`);

        if (reasons.length === 0) reasons.push('Neutral market conditions');

        return reasons.join(', ');
    }
}

module.exports = SentimentAnalyzer;
