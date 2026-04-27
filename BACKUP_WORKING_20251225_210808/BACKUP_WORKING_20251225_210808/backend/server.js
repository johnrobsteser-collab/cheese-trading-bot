/**
 * Cheese Trading - Backend Server
 * Handles subscriptions and trading API
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3500;

// Configuration
const SUBSCRIPTION_ADDRESS = '0x96e12d8940672fcb8067cab30100b1d9dd48a1e5';
const SUBSCRIPTION_FEE = 500; // NCH
const BLOCKCHAIN_API = 'https://api.cheesecoindev.app';
const API_KEY = '154db3748b7be24621d9f6a8e90619e150f865de65d72e979fbcbe37876afbf8';

// Founder wallets - free access (no subscription needed)
const FOUNDER_WALLETS = [
    '0xa25f52f081c3397bbc8d2ed12146757c470e049d'   // Robert Terre - Founder
].map(w => w.toLowerCase());

// Check if address is founder
const isFounder = (address) => FOUNDER_WALLETS.includes(address?.toLowerCase());

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// Store active subscriptions (in production, use database)
const subscriptions = new Map();

// Root - API Info
app.get('/api', (req, res) => {
    res.json({
        name: 'Cheese Trading API',
        version: '1.0.0',
        subscriptionFee: `${SUBSCRIPTION_FEE} NCH/month`,
        subscriptionAddress: SUBSCRIPTION_ADDRESS,
        endpoints: {
            health: '/api/health',
            checkSubscription: '/api/subscription/:address',
            strategies: '/api/strategies',
            trades: '/api/trades/:address'
        }
    });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Check subscription status
app.get('/api/subscription/:address', async (req, res) => {
    const { address } = req.params;

    // Founder wallets have permanent free access
    if (isFounder(address)) {
        return res.json({
            active: true,
            tier: 'founder',
            expiresAt: 'never',
            daysRemaining: Infinity,
            message: 'Founder account - permanent access'
        });
    }

    try {
        // Check cache first
        const cached = subscriptions.get(address.toLowerCase());
        if (cached && cached.expiresAt > Date.now()) {
            return res.json({
                active: true,
                expiresAt: new Date(cached.expiresAt).toISOString(),
                daysRemaining: Math.ceil((cached.expiresAt - Date.now()) / (24 * 60 * 60 * 1000))
            });
        }

        // Verify on blockchain
        const response = await fetch(
            `${BLOCKCHAIN_API}/api/transactions/${address}?apiKey=${API_KEY}`
        );
        const transactions = await response.json();

        if (!Array.isArray(transactions)) {
            return res.json({ active: false, reason: 'Could not fetch transactions' });
        }

        const oneMonthAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
        const payment = transactions.find(tx =>
            tx.to?.toLowerCase() === SUBSCRIPTION_ADDRESS.toLowerCase() &&
            tx.amount >= SUBSCRIPTION_FEE &&
            new Date(tx.timestamp).getTime() > oneMonthAgo
        );

        if (payment) {
            const expiresAt = new Date(payment.timestamp).getTime() + (30 * 24 * 60 * 60 * 1000);

            // Cache subscription
            subscriptions.set(address.toLowerCase(), { expiresAt });

            return res.json({
                active: true,
                expiresAt: new Date(expiresAt).toISOString(),
                daysRemaining: Math.ceil((expiresAt - Date.now()) / (24 * 60 * 60 * 1000)),
                paymentTx: payment.hash
            });
        }

        res.json({
            active: false,
            reason: 'No valid subscription payment found',
            requiredAmount: SUBSCRIPTION_FEE,
            payTo: SUBSCRIPTION_ADDRESS
        });
    } catch (error) {
        console.error('Subscription check error:', error);
        res.status(500).json({ active: false, error: error.message });
    }
});

// Get available strategies
app.get('/api/strategies', (req, res) => {
    res.json({
        strategies: [
            {
                id: 'grid',
                name: 'Grid Trading',
                description: 'Buy and sell at fixed price intervals',
                parameters: ['token', 'network', 'lowerPrice', 'upperPrice', 'gridLevels', 'orderSize']
            },
            {
                id: 'dca',
                name: 'DCA (Dollar Cost Average)',
                description: 'Buy fixed amounts at regular intervals',
                parameters: ['token', 'network', 'amount', 'interval']
            },
            {
                id: 'arbitrage',
                name: 'Cross-DEX Arbitrage',
                description: 'Profit from price differences between DEXes',
                parameters: ['tokens', 'networks', 'minProfitPercent', 'tradeSize']
            }
        ]
    });
});

// Get user trades
app.get('/api/trades/:address', (req, res) => {
    const { address } = req.params;

    // In production, fetch from database
    res.json({
        address,
        trades: [],
        totalTrades: 0,
        totalProfit: 0
    });
});

// Verify subscription middleware
const requireSubscription = async (req, res, next) => {
    const address = req.headers['x-wallet-address'] || req.query.wallet;

    if (!address) {
        return res.status(401).json({ error: 'Wallet address required' });
    }

    // Founders bypass subscription check
    if (isFounder(address)) {
        req.wallet = address;
        req.isFounder = true;
        return next();
    }

    try {
        const cached = subscriptions.get(address.toLowerCase());
        if (cached && cached.expiresAt > Date.now()) {
            req.wallet = address;
            return next();
        }

        // Re-verify subscription
        const response = await fetch(
            `${BLOCKCHAIN_API}/api/transactions/${address}?apiKey=${API_KEY}`
        );
        const transactions = await response.json();

        const oneMonthAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
        const payment = transactions?.find?.(tx =>
            tx.to?.toLowerCase() === SUBSCRIPTION_ADDRESS.toLowerCase() &&
            tx.amount >= SUBSCRIPTION_FEE &&
            new Date(tx.timestamp).getTime() > oneMonthAgo
        );

        if (!payment) {
            return res.status(403).json({
                error: 'Active subscription required',
                payAmount: SUBSCRIPTION_FEE,
                payTo: SUBSCRIPTION_ADDRESS
            });
        }

        req.wallet = address;
        next();
    } catch (error) {
        res.status(500).json({ error: 'Subscription verification failed' });
    }
};

// Protected endpoint example
app.post('/api/bot/start', requireSubscription, (req, res) => {
    const { strategies } = req.body;

    res.json({
        success: true,
        message: 'Bot started',
        wallet: req.wallet,
        strategies
    });
});

// Serve frontend
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/dashboard.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`🧀 Cheese Trading Server running on port ${PORT}`);
    console.log(`   Frontend: http://localhost:${PORT}`);
    console.log(`   API: http://localhost:${PORT}/api`);
    console.log(`   Subscription: ${SUBSCRIPTION_FEE} NCH to ${SUBSCRIPTION_ADDRESS}`);
});

module.exports = app;
