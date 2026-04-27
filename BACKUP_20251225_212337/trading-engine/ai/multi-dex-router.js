/**
 * CHEESE Trading Bot - Multi-DEX Smart Router
 * Finds the BEST price across ALL DEXes
 * Routes trades for maximum profit
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

const { ethers } = require('ethers');
const fetch = globalThis.fetch || require('node-fetch');

// DEX configurations for each network
const DEX_CONFIG = {
    bsc: [
        { name: 'PancakeSwap V2', router: '0x10ED43C718714eb63d5aA57B78B54704E256024E', factory: '0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73' },
        { name: 'PancakeSwap V3', router: '0x13f4EA83D0bd40E75C8222255bc855a974568Dd4', factory: '0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865' },
        { name: 'BiSwap', router: '0x3a6d8cA21D1CF76F653A67577FA0D27453350dD8', factory: '0x858E3312ed3A876947EA49d572A7C42DE08af7EE' },
        { name: 'ApeSwap', router: '0xcF0feBd3f17CEf5b47b0cD257aCf6025c5BFf3b7', factory: '0x0841BD0B734E4F5853f0dD8d7Ea041c241fb0Da6' },
        { name: 'BabySwap', router: '0x325E343f1dE602396E256B67eFd1F61C3A6B38Bd', factory: '0x86407bEa2078ea5f5EB5A52B2caA963bC1F889Da' }
    ],
    ethereum: [
        { name: 'Uniswap V2', router: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', factory: '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f' },
        { name: 'Uniswap V3', router: '0xE592427A0AEce92De3Edee1F18E0157C05861564', factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984' },
        { name: 'SushiSwap', router: '0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F', factory: '0xC0AEe478e3658e2610c5F7A4A2E1777cE9e4f2Ac' }
    ],
    polygon: [
        { name: 'QuickSwap', router: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff', factory: '0x5757371414417b8C6CAad45bAeF941aBc7d3Ab32' },
        { name: 'SushiSwap', router: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506', factory: '0xc35DADB65012eC5796536bD9864eD8773aBc74C4' }
    ]
};

const ROUTER_ABI = [
    'function getAmountsOut(uint amountIn, address[] path) view returns (uint[] amounts)',
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)'
];

class MultiDEXRouter {
    constructor(providers) {
        this.providers = providers;
        this.priceCache = {};
        this.cacheTime = 5000; // 5 second cache
        console.log('🔀 Multi-DEX Smart Router initialized');
    }

    // Get quote from a specific DEX
    async getQuote(network, dex, tokenIn, tokenOut, amountIn, provider) {
        try {
            const router = new ethers.Contract(dex.router, ROUTER_ABI, provider);
            const path = [tokenIn, tokenOut];
            const amounts = await router.getAmountsOut(amountIn, path);

            return {
                dex: dex.name,
                router: dex.router,
                amountOut: amounts[1],
                path,
                network
            };
        } catch (error) {
            return null; // DEX doesn't have liquidity for this pair
        }
    }

    // Find BEST price across all DEXes
    async findBestRoute(network, tokenIn, tokenOut, amountIn) {
        console.log(`\n🔍 Finding best price across ${DEX_CONFIG[network]?.length || 0} DEXes...`);

        const provider = this.providers[network];
        if (!provider) {
            console.log(`❌ No provider for ${network}`);
            return null;
        }

        const dexes = DEX_CONFIG[network] || [];
        const quotes = [];

        // Query all DEXes in parallel
        const quotePromises = dexes.map(dex =>
            this.getQuote(network, dex, tokenIn, tokenOut, amountIn, provider)
        );

        const results = await Promise.all(quotePromises);

        for (const quote of results) {
            if (quote && quote.amountOut > 0n) {
                quotes.push(quote);
                console.log(`   ${quote.dex}: ${ethers.formatUnits(quote.amountOut, 18)}`);
            }
        }

        if (quotes.length === 0) {
            console.log('❌ No liquidity found on any DEX');
            return null;
        }

        // Sort by best output
        quotes.sort((a, b) => {
            if (a.amountOut > b.amountOut) return -1;
            if (a.amountOut < b.amountOut) return 1;
            return 0;
        });

        const best = quotes[0];
        const worst = quotes[quotes.length - 1];

        // Calculate savings
        const savings = best.amountOut - worst.amountOut;
        const savingsPercent = Number(savings) / Number(best.amountOut) * 100;

        console.log(`\n✅ Best: ${best.dex} (+${savingsPercent.toFixed(2)}% vs worst)`);

        return {
            best,
            allQuotes: quotes,
            savings: {
                amount: savings,
                percent: savingsPercent
            }
        };
    }

    // Find arbitrage opportunities across DEXes
    async findArbitrage(network, tokenA, tokenB, amountIn) {
        console.log(`\n⚡ Scanning for arbitrage opportunities...`);

        const provider = this.providers[network];
        const dexes = DEX_CONFIG[network] || [];

        // Get prices on all DEXes
        const prices = {};

        for (const dex of dexes) {
            try {
                const router = new ethers.Contract(dex.router, ROUTER_ABI, provider);

                // A -> B price
                const amountsAB = await router.getAmountsOut(amountIn, [tokenA, tokenB]);

                // B -> A price (using output from A->B)
                const amountsBA = await router.getAmountsOut(amountsAB[1], [tokenB, tokenA]);

                prices[dex.name] = {
                    router: dex.router,
                    amountOut: amountsAB[1],
                    roundTrip: amountsBA[1],
                    profit: amountsBA[1] - amountIn
                };
            } catch (e) {
                // Skip DEXes without liquidity
            }
        }

        // Find best arbitrage path
        const dexNames = Object.keys(prices);
        let bestArb = null;

        for (let i = 0; i < dexNames.length; i++) {
            for (let j = 0; j < dexNames.length; j++) {
                if (i === j) continue;

                const buyDex = dexNames[i];
                const sellDex = dexNames[j];

                const buyPrice = prices[buyDex];
                const sellPrice = prices[sellDex];

                if (!buyPrice || !sellPrice) continue;

                // Calculate profit if buy on DEX i, sell on DEX j
                const profit = sellPrice.amountOut - buyPrice.amountOut;
                const profitPercent = Number(profit) / Number(amountIn) * 100;

                if (profitPercent > 0.5) { // >0.5% profit threshold
                    if (!bestArb || profitPercent > bestArb.profitPercent) {
                        bestArb = {
                            buyOn: buyDex,
                            sellOn: sellDex,
                            profit,
                            profitPercent,
                            buyRouter: prices[buyDex].router,
                            sellRouter: prices[sellDex].router
                        };
                    }
                }
            }
        }

        if (bestArb) {
            console.log(`\n🎯 ARBITRAGE FOUND!`);
            console.log(`   Buy on: ${bestArb.buyOn}`);
            console.log(`   Sell on: ${bestArb.sellOn}`);
            console.log(`   Profit: ${bestArb.profitPercent.toFixed(2)}%`);
        } else {
            console.log(`   No profitable arbitrage found (need >0.5%)`);
        }

        return bestArb;
    }

    // Execute optimized swap through best DEX
    async executeOptimizedSwap(network, tokenIn, tokenOut, amountIn, signer, slippage = 1) {
        const route = await this.findBestRoute(network, tokenIn, tokenOut, amountIn);

        if (!route) {
            return { success: false, error: 'No route found' };
        }

        const { best } = route;
        const router = new ethers.Contract(best.router, ROUTER_ABI, signer);

        // Calculate minimum output with slippage
        const slippageFactor = BigInt(1000 - slippage * 10);
        const minAmountOut = (best.amountOut * slippageFactor) / 1000n;

        const deadline = Math.floor(Date.now() / 1000) + 300;

        console.log(`\n🔀 Executing swap through ${best.dex}...`);

        try {
            const tx = await router.swapExactTokensForTokens(
                amountIn,
                minAmountOut,
                best.path,
                signer.address,
                deadline
            );

            const receipt = await tx.wait();

            return {
                success: true,
                dex: best.dex,
                hash: tx.hash,
                savings: route.savings,
                gasUsed: receipt.gasUsed.toString()
            };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }
}

module.exports = MultiDEXRouter;
