import { PublicKey } from "@solana/web3.js";


export function parsePublicKey(address: string): PublicKey | null {
  try {
    const pk = new PublicKey(address);
    pk.toBytes(); 
    return pk;
  } catch {
    return null;
  }
}
