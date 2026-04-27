/**
 * Social Media Agent - Twitter/Reddit/Social Sentiment
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class SocialAgent {
    constructor() {
        this.socialCache = {};
        this.cacheDuration = 5 * 60 * 1000; // 5 minutes
    }

    // Get social metrics from CoinGecko (includes social stats)
    async fetchSocialMetrics(symbol) {
        try {
            // Map symbols to CoinGecko IDs
            const symbolMap = {
                'BTC': 'bitcoin',
                'ETH': 'ethereum',
                'BNB': 'binancecoin',
                'MATIC': 'matic-network',
                'SOL': 'solana',
                'DOGE': 'dogecoin'
            };

            const coinId = symbolMap[symbol.toUpperCase()] || symbol.toLowerCase();

            const response = await fetch(
                `https://api.coingecko.com/api/v3/coins/${coinId}?localization=false&tickers=false&market_data=true&community_data=true&developer_data=false`
            );
            const data = await response.json();

            return {
                twitterFollowers: data.community_data?.twitter_followers || 0,
                redditSubscribers: data.community_data?.reddit_subscribers || 0,
                redditActiveAccounts: data.community_data?.reddit_accounts_active_48h || 0,
                sentimentVotesUp: data.sentiment_votes_up_percentage || 50,
                sentimentVotesDown: data.sentiment_votes_down_percentage || 50,
                priceChangePercentage24h: data.market_data?.price_change_percentage_24h || 0
            };
        } catch (error) {
            console.log('Social metrics fetch error:', error.message);
            return null;
        }
    }

    // Analyze social sentiment
    async analyze(symbol) {
        // Check cache
        const cacheKey = symbol.toUpperCase();
        const cached = this.socialCache[cacheKey];
        if (cached && Date.now() - cached.time < this.cacheDuration) {
            return cached.result;
        }

        const metrics = await this.fetchSocialMetrics(symbol);

        if (!metrics) {
            return {
                signal: 'hold',
                confidence: 0.5,
                reason: 'Unable to fetch social data'
            };
        }

        let signal = 'hold';
        let confidence = 0.5;
        let reason = '';

        // Calculate social sentiment score
        const sentimentRatio = metrics.sentimentVotesUp / (metrics.sentimentVotesUp + metrics.sentimentVotesDown || 1);
        const activityScore = Math.min(metrics.redditActiveAccounts / 1000, 5) / 5; // Normalized 0-1

        // Strong positive sentiment
        if (sentimentRatio > 0.65) {
            signal = 'buy';
            confidence = 0.6 + (sentimentRatio - 0.65) * 2;
            reason = `Strong social bullish sentiment (${(sentimentRatio * 100).toFixed(0)}% positive)`;
        }
        // Strong negative sentiment
        else if (sentimentRatio < 0.35) {
            signal = 'sell';
            confidence = 0.6 + (0.35 - sentimentRatio) * 2;
            reason = `Strong social bearish sentiment (${(sentimentRatio * 100).toFixed(0)}% positive)`;
        }
        // High activity with price movement
        else if (activityScore > 0.7 && Math.abs(metrics.priceChangePercentage24h) > 5) {
            signal = metrics.priceChangePercentage24h > 0 ? 'buy' : 'sell';
            confidence = 0.65;
            reason = `High social activity with ${metrics.priceChangePercentage24h > 0 ? 'positive' : 'negative'} price action`;
        } else {
            reason = `Neutral social sentiment (${(sentimentRatio * 100).toFixed(0)}% positive)`;
        }

        const result = {
            signal,
            confidence: Math.min(confidence, 0.9),
            sentimentRatio,
            metrics,
            reason
        };

        // Cache result
        this.socialCache[cacheKey] = { time: Date.now(), result };

        return result;
    }
}

module.exports = SocialAgent;
