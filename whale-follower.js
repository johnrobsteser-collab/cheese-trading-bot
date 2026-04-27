/**
 * WHALE FOLLOWER BOT
 * 
 * Copies trades from most profitable BSC wallets
 * They do the research, we profit
 */

const { ethers } = require('ethers');
const WebSocket = require('ws');

const provider = new ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org');
const wallet = new ethers.Wallet(
    '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c',
    provider
);

// Top profitable BSC wallets (found via BSCScan)
const WHALES = [
    '0x8894E0a0c962CB723c1976a4421c95949bE2D4E3', // Binance Hot Wallet
    '0x28C6c06298d514Db089934071355E5743bf21d60', // Binance 14
    '0x21a31Ee1afC51d94C2eFcCAa2092aD1028285549', // Binance 15
];

const PANCAKE_ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';
const ROUTER_ABI = [
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)'
];

const ERC20_ABI = [
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function balanceOf(address account) view returns (uint256)',
    'function allowance(address owner, address spender) view returns (uint256)'
];

console.log('🐋 WHALE FOLLOWER BOT\n');
console.log('Watching wallets:');
WHALES.forEach((w, i) => console.log(`  ${i + 1}. ${w}`));
console.log('\nWaiting for whale trades...\n');

// Monitor pending transactions
provider.on('pending', async (txHash) => {
    try {
        const tx = await provider.getTransaction(txHash);

        if (!tx || !tx.from) return;

        // Check if transaction is from a whale
        const whaleAddress = tx.from.toLowerCase();
        if (!WHALES.some(w => w.toLowerCase() === whaleAddress)) return;

        // Check if it's a swap on PancakeSwap
        if (tx.to?.toLowerCase() !== PANCAKE_ROUTER.toLowerCase()) return;

        console.log(`\n🐋 WHALE TRADE DETECTED!`);
        console.log(`Whale: ${tx.from.substring(0, 10)}...`);
        console.log(`Hash: ${txHash.substring(0, 10)}...`);

        // Decode the transaction to get swap details
        const router = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, provider);

        try {
            const decoded = router.interface.parseTransaction({ data: tx.data });

            if (decoded && decoded.name === 'swapExactTokensForTokens') {
                const amountIn = decoded.args.amountIn;
                const path = decoded.args.path;

                console.log(`Amount: ${ethers.formatUnits(amountIn, 18)}`);
                console.log(`Path: ${path[0].substring(0, 10)}... -> ${path[path.length - 1].substring(0, 10)}...`);

                // Copy the trade with 10% of their size
                const ourAmount = amountIn / 10n;

                console.log(`\n💰 COPYING TRADE (10% size)...`);

                // Check if we have the input token
                const tokenIn = new ethers.Contract(path[0], ERC20_ABI, wallet);
                const balance = await tokenIn.balanceOf(wallet.address);

                if (balance >= ourAmount) {
                    // Approve if needed
                    const allowance = await tokenIn.allowance(wallet.address, PANCAKE_ROUTER);
                    if (allowance < ourAmount) {
                        console.log('Approving token...');
                        const approveTx = await tokenIn.approve(PANCAKE_ROUTER, ethers.MaxUint256);
                        await approveTx.wait();
                    }

                    // Execute the same swap
                    const routerWithSigner = new ethers.Contract(PANCAKE_ROUTER, ROUTER_ABI, wallet);
                    const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20 minutes
                    const minOut = 0; // Accept any amount for copy trade

                    const copyTx = await routerWithSigner.swapExactTokensForTokens(
                        ourAmount,
                        minOut,
                        path,
                        wallet.address,
                        deadline,
                        { gasLimit: 300000 }
                    );

                    console.log(`✅ COPIED! Tx: ${copyTx.hash}`);

                } else {
                    console.log(`⚠️ Insufficient balance to copy`);
                }
            }

        } catch (decodeErr) {
            // Not a swap we can decode
        }

    } catch (err) {
        // Silently continue
    }
});

// Keep alive
setInterval(() => {
    console.log(`[${new Date().toLocaleTimeString()}] Monitoring...`);
}, 60000);
