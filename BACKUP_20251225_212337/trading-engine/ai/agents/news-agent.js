/**
 * News Headline Agent - Crypto News Sentiment Analysis
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class NewsAgent {
    constructor() {
        this.newsCache = [];
        this.cacheTime = 0;
        this.cacheDuration = 5 * 60 * 1000; // 5 minutes
    }

    // Fetch crypto news from free APIs
    async fetchNews(symbol) {
        try {
            // Try CryptoCompare News API (free tier)
            const response = await fetch(
                `https://min-api.cryptocompare.com/data/v2/news/?categories=${symbol}&excludeCategories=Sponsored`
            );
            const data = await response.json();
            return data.Data || [];
        } catch (error) {
            console.log('News fetch error:', error.message);
            return [];
        }
    }

    // Analyze sentiment from news titles
    analyzeSentiment(newsItems) {
        if (!newsItems || newsItems.length === 0) {
            return { sentiment: 'neutral', score: 0.5 };
        }

        // Bullish keywords
        const bullishWords = ['surge', 'soar', 'rally', 'bullish', 'breakout', 'gain',
            'high', 'record', 'buy', 'accumulate', 'moon', 'pump', 'upgrade', 'adoption',
            'institutional', 'partnership', 'launch', 'positive', 'growth', 'profit'];

        // Bearish keywords
        const bearishWords = ['crash', 'drop', 'fall', 'bearish', 'sell', 'dump',
            'low', 'fear', 'risk', 'warning', 'scam', 'hack', 'ban', 'regulation',
            'lawsuit', 'investigation', 'negative', 'loss', 'decline', 'correction'];

        let bullishCount = 0;
        let bearishCount = 0;
        let totalWeight = 0;

        for (const news of newsItems.slice(0, 20)) {
            const title = (news.title || '').toLowerCase();
            const body = (news.body || '').toLowerCase().slice(0, 200);
            const text = title + ' ' + body;

            // Weight recent news higher
            const ageHours = (Date.now() - (news.published_on * 1000)) / (1000 * 60 * 60);
            const weight = Math.max(0.1, 1 - (ageHours / 24));

            for (const word of bullishWords) {
                if (text.includes(word)) bullishCount += weight;
            }
            for (const word of bearishWords) {
                if (text.includes(word)) bearishCount += weight;
            }
            totalWeight += weight;
        }

        const normalizedBullish = totalWeight > 0 ? bullishCount / totalWeight : 0;
        const normalizedBearish = totalWeight > 0 ? bearishCount / totalWeight : 0;

        const netSentiment = normalizedBullish - normalizedBearish;

        if (netSentiment > 0.3) {
            return { sentiment: 'bullish', score: 0.5 + netSentiment };
        } else if (netSentiment < -0.3) {
            return { sentiment: 'bearish', score: 0.5 + netSentiment };
        }
        return { sentiment: 'neutral', score: 0.5 };
    }

    // Main analysis function
    async analyze(symbol) {
        // Check cache
        if (Date.now() - this.cacheTime < this.cacheDuration && this.newsCache.length > 0) {
            return this.analyzeSentiment(this.newsCache);
        }

        const news = await this.fetchNews(symbol);
        this.newsCache = news;
        this.cacheTime = Date.now();

        const sentimentResult = this.analyzeSentiment(news);

        let signal = 'hold';
        let confidence = 0.5;
        let reason = '';

        if (sentimentResult.sentiment === 'bullish') {
            signal = 'buy';
            confidence = Math.min(sentimentResult.score, 0.85);
            reason = `Bullish news sentiment (${news.length} articles analyzed)`;
        } else if (sentimentResult.sentiment === 'bearish') {
            signal = 'sell';
            confidence = Math.min(1 - sentimentResult.score, 0.85);
            reason = `Bearish news sentiment (${news.length} articles analyzed)`;
        } else {
            reason = `Neutral news sentiment (${news.length} articles)`;
        }

        return {
            signal,
            confidence,
            sentiment: sentimentResult.sentiment,
            newsCount: news.length,
            reason
        };
    }
}

module.exports = NewsAgent;
