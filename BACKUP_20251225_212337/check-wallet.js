const { ethers } = require('ethers');

// Your wallet address (derived from private key)
const WALLET_ADDRESS = '0x9a4E604Ccef19f1ab9A4509dccB2F00D244d394E';

// BSC Mainnet RPC
const BSC_RPC = 'https://bsc-dataseed1.binance.org/';

// USDT Contract on BSC
const USDT_CONTRACT = '0x55d398326f99059fF775485246999027B3197955';

// ERC20 ABI
const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function decimals() view returns (uint8)',
    'function symbol() view returns (string)',
    'function name() view returns (string)'
];

async function checkWallet() {
    console.log('🔍 CHECKING REAL BLOCKCHAIN DATA...\n');
    console.log('━'.repeat(60));

    try {
        // Connect to BSC
        console.log('📡 Connecting to BSC Mainnet...');
        const provider = new ethers.JsonRpcProvider(BSC_RPC);

        // Check BNB balance
        console.log('💰 Checking BNB balance...');
        const bnbBalance = await provider.getBalance(WALLET_ADDRESS);
        const bnbAmount = ethers.formatEther(bnbBalance);

        console.log(`\n✅ WALLET CONNECTED: ${WALLET_ADDRESS}`);
        console.log(`   BNB Balance: ${parseFloat(bnbAmount).toFixed(4)} BNB`);

        // Check USDT balance
        console.log('\n💵 Checking USDT balance...');
        const usdtContract = new ethers.Contract(USDT_CONTRACT, ERC20_ABI, provider);

        const usdtBalance = await usdtContract.balanceOf(WALLET_ADDRESS);
        const decimals = await usdtContract.decimals();
        const usdtAmount = ethers.formatUnits(usdtBalance, decimals);

        console.log(`   USDT Balance: ${parseFloat(usdtAmount).toFixed(2)} USDT`);

        console.log('\n━'.repeat(60));

        if (parseFloat(usdtAmount) >= 20) {
            console.log('\n🎉 YOU HAVE ENOUGH USDT TO START TRADING!');
            console.log(`   Minimum needed: $20 USDT`);
            console.log(`   You have: $${parseFloat(usdtAmount).toFixed(2)} USDT`);
            console.log('\n✅ Bot will start trading when AI confidence reaches 65%+');
        } else if (parseFloat(usdtAmount) > 0) {
            console.log(`\n⚠️ USDT found but below minimum trade size ($20)`);
            console.log(`   You have: $${parseFloat(usdtAmount).toFixed(2)} USDT`);
            console.log(`   Need: $20+ USDT to trade`);
        } else {
            console.log('\n⚠️ No USDT found in wallet');
            console.log('   Add USDT on BSC network to start trading');
        }

        console.log('\n━'.repeat(60));
        console.log('\n✅ THIS IS YOUR REAL WALLET - CONNECTED TO REAL BLOCKCHAIN!');

    } catch (error) {
        console.error('❌ Error checking wallet:', error.message);
    }
}

checkWallet();
