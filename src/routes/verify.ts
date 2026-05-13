import { Router, Request, Response } from "express";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { parsePublicKey } from "../solana";

const router = Router();

// POST /api/verify-ownership
router.post("/", (req: Request, res: Response) => {
  const { address, message, signature } = req.body;

  if (!address || typeof address !== "string") {
    return res.status(400).json({ error: "Missing or invalid field: address" });
  }
  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "Missing or invalid field: message" });
  }
  if (!signature || typeof signature !== "string") {
    return res.status(400).json({ error: "Missing or invalid field: signature" });
  }

  const pubkey = parsePublicKey(address);
  if (!pubkey) {
    return res.status(400).json({ error: "Invalid address" });
  }

  let sigBytes: Uint8Array;
  try {
    sigBytes = bs58.decode(signature);
  } catch {
    return res.status(400).json({ error: "Invalid signature encoding (expected base58)" });
  }

  if (sigBytes.length !== 64) {
    return res.status(400).json({ error: "Invalid signature length (expected 64 bytes)" });
  }

  const messageBytes = new TextEncoder().encode(message);
  const publicKeyBytes = pubkey.toBytes();

  const valid = nacl.sign.detached.verify(messageBytes, sigBytes, publicKeyBytes);

  return res.status(200).json({ valid });
});

export default router;
