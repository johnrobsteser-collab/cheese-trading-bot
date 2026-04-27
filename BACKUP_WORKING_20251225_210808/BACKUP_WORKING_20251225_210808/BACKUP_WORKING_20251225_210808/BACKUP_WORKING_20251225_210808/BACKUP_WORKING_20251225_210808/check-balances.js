// Quick script to check wallet balances
const { ethers } = require('ethers');

const WALLET = '0x9a4E604Ccef19f1ab9A4509dccB2F00D244d394E';
const BSC_RPC = 'https://bsc-dataseed1.binance.org';

const ERC20_ABI = [
    'function balanceOf(address) view returns (uint256)',
    'function decimals() view returns (uint8)',
    'function symbol() view returns (string)'
];

async function checkBalances() {
    const provider = new ethers.JsonRpcProvider(BSC_RPC);

    console.log('🔍 Checking wallet balances for:', WALLET);
    console.log();

    // Check BNB balance
    const bnbBalance = await provider.getBalance(WALLET);
    console.log('BNB Balance:', ethers.formatEther(bnbBalance), 'BNB');
    console.log('BNB Value: ~$' + (parseFloat(ethers.formatEther(bnbBalance)) * 849).toFixed(2));
    console.log();

    // Check USDT
    const USDT = '0x55d398326f99059fF775485246999027B3197955';
    const usdtContract = new ethers.Contract(USDT, ERC20_ABI, provider);
    const usdtBalance = await usdtContract.balanceOf(WALLET);
    const usdtDecimals = await usdtContract.decimals();
    console.log('USDT Balance:', ethers.formatUnits(usdtBalance, usdtDecimals), 'USDT');
    console.log();

    // Check ETH (Binance-Peg)
    const ETH = '0x2170Ed0880ac9A755fd29B2688956BD959F933F8';
    const ethContract = new ethers.Contract(ETH, ERC20_ABI, provider);
    const ethBalance = await ethContract.balanceOf(WALLET);
    console.log('ETH Balance:', ethers.formatEther(ethBalance), 'ETH');
    console.log('ETH Value: ~$' + (parseFloat(ethers.formatEther(ethBalance)) * 2964).toFixed(2));
    console.log();

    // Summary
    const totalValue =
        parseFloat(ethers.formatEther(bnbBalance)) * 849 +
        parseFloat(ethers.formatUnits(usdtBalance, usdtDecimals)) +
        parseFloat(ethers.formatEther(ethBalance)) * 2964;

    console.log('═══════════════════════════════');
    console.log('💰 TOTAL PORTFOLIO VALUE: ~$' + totalValue.toFixed(2));
    console.log('═══════════════════════════════');
}

checkBalances().catch(console.error);
