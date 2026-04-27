/**
 * QuickSwap DEX Connector - Polygon Network
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class QuickSwapConnector {
    constructor() {
        this.name = 'QuickSwap';
        this.network = 'polygon';
        this.chainId = 137;
        this.rpc = 'https://rpc.ankr.com/polygon';

        // QuickSwap Router
        this.routerAddress = '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff';

        // Common tokens on Polygon
        this.tokens = {
            'MATIC': { address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', decimals: 18 }, // WMATIC
            'USDT': { address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', decimals: 6 },
            'USDC': { address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', decimals: 6 },
            'WETH': { address: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', decimals: 18 },
            'WBTC': { address: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6', decimals: 8 },
            'QUICK': { address: '0xB5C064F955D8e7F38fE0460C556a72987494eE17', decimals: 18 }
        };

        this.wallet = null;
        this.provider = null;
        this.signer = null;
    }

    async initialize(walletAddress, privateKey) {
        this.wallet = walletAddress;

        if (typeof ethers !== 'undefined') {
            this.provider = new ethers.JsonRpcProvider(this.rpc);
            this.signer = new ethers.Wallet(privateKey, this.provider);
        }

        console.log(`🔷 QuickSwap connector initialized for ${walletAddress.slice(0, 6)}...`);
    }

    async getPrice(tokenSymbol) {
        try {
            const cgIds = {
                'MATIC': 'matic-network',
                'USDT': 'tether',
                'USDC': 'usd-coin',
                'WETH': 'weth',
                'WBTC': 'wrapped-bitcoin',
                'QUICK': 'quickswap'
            };

            const id = cgIds[tokenSymbol];
            if (!id) return null;

            const response = await fetch(
                `https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`
            );
            const data = await response.json();
            return data[id]?.usd || null;
        } catch (error) {
            console.error(`QuickSwap price error for ${tokenSymbol}:`, error.message);
            return null;
        }
    }

    async getQuote(tokenIn, tokenOut, amountIn) {
        const price = await this.getPrice(tokenIn);
        const outPrice = await this.getPrice(tokenOut);

        if (!price || !outPrice) throw new Error('Unable to get prices');

        const amountOut = (amountIn * price) / outPrice;
        return { amountIn, amountOut, price: price / outPrice, priceImpact: 0.3 };
    }

    async buy(tokenSymbol, amountUSD, slippage = 0.5) {
        if (!this.signer) throw new Error('Signer not initialized');

        const token = this.tokens[tokenSymbol];
        if (!token) throw new Error(`Token ${tokenSymbol} not supported`);

        const usdc = this.tokens['USDC'];
        const price = await this.getPrice(tokenSymbol);
        const amountOut = amountUSD / price;
        const minAmountOut = amountOut * (1 - slippage / 100);

        console.log(`🛒 [QuickSwap] Buying ~${amountOut.toFixed(4)} ${tokenSymbol} for $${amountUSD}`);

        const routerABI = [
            'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)'
        ];

        const router = new ethers.Contract(this.routerAddress, routerABI, this.signer);
        const path = [usdc.address, token.address];
        const deadline = Math.floor(Date.now() / 1000) + 300;

        const tx = await router.swapExactTokensForTokens(
            ethers.parseUnits(amountUSD.toString(), usdc.decimals),
            ethers.parseUnits(minAmountOut.toFixed(6), token.decimals),
            path,
            this.wallet,
            deadline
        );

        const receipt = await tx.wait();
        return { success: true, hash: receipt.hash, amountIn: amountUSD, amountOut, token: tokenSymbol, network: 'polygon' };
    }

    async sell(tokenSymbol, amount, slippage = 0.5) {
        if (!this.signer) throw new Error('Signer not initialized');

        const token = this.tokens[tokenSymbol];
        if (!token) throw new Error(`Token ${tokenSymbol} not supported`);

        const usdc = this.tokens['USDC'];
        const price = await this.getPrice(tokenSymbol);
        const amountOut = amount * price;
        const minAmountOut = amountOut * (1 - slippage / 100);

        console.log(`💰 [QuickSwap] Selling ${amount} ${tokenSymbol} for ~$${amountOut.toFixed(2)}`);

        const routerABI = [
            'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)'
        ];

        const router = new ethers.Contract(this.routerAddress, routerABI, this.signer);
        const path = [token.address, usdc.address];
        const deadline = Math.floor(Date.now() / 1000) + 300;

        const tx = await router.swapExactTokensForTokens(
            ethers.parseUnits(amount.toString(), token.decimals),
            ethers.parseUnits(minAmountOut.toFixed(6), usdc.decimals),
            path,
            this.wallet,
            deadline
        );

        const receipt = await tx.wait();
        return { success: true, hash: receipt.hash, amountIn: amount, amountOut, token: tokenSymbol, network: 'polygon' };
    }

    async getBalance(tokenSymbol) {
        const token = this.tokens[tokenSymbol];
        if (!token || !this.provider) return 0;

        if (tokenSymbol === 'MATIC') {
            const balance = await this.provider.getBalance(this.wallet);
            return parseFloat(ethers.formatEther(balance));
        }

        const abi = ['function balanceOf(address) view returns (uint256)'];
        const contract = new ethers.Contract(token.address, abi, this.provider);
        const balance = await contract.balanceOf(this.wallet);
        return parseFloat(ethers.formatUnits(balance, token.decimals));
    }
}

module.exports = QuickSwapConnector;
