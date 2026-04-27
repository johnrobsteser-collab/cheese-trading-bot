const { ethers } = require('ethers');

const RPC = 'https://bsc-dataseed1.binance.org';
const USDT_ADDRESS = '0x55d398326f99059fF775485246999027B3197955'; // BSC USDT
const ABI = ['function decimals() view returns (uint8)'];

async function checkDecimals() {
    const provider = new ethers.JsonRpcProvider(RPC);
    const contract = new ethers.Contract(USDT_ADDRESS, ABI, provider);

    try {
        const decimals = await contract.decimals();
        console.log(`BSC USDT Decimals: ${decimals}`);
    } catch (e) {
        console.error('Error fetching decimals:', e.message);
    }
}

checkDecimals();
