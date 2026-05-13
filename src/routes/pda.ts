import { Router, Request, Response } from "express";
import { PublicKey } from "@solana/web3.js";
import { parsePublicKey } from "../solana";

const router = Router();

// POST /api/derive-pda
router.post("/", (req: Request, res: Response) => {
  const { programId, seeds } = req.body;

  if (!programId || typeof programId !== "string") {
    return res.status(400).json({ error: "Missing or invalid field: programId" });
  }

  const programPubkey = parsePublicKey(programId);
  if (!programPubkey) {
    return res.status(400).json({ error: "Invalid programId" });
  }

  if (!seeds || !Array.isArray(seeds)) {
    return res.status(400).json({ error: "Missing or invalid field: seeds (must be an array)" });
  }

  // Validate each seed
  const seedBuffers: Buffer[] = [];
  for (let i = 0; i < seeds.length; i++) {
    const seed = seeds[i];
    if (typeof seed !== "string") {
      return res.status(400).json({ error: `Seed at index ${i} must be a string` });
    }
    const encoded = Buffer.from(seed, "utf-8");
    if (encoded.length > 32) {
      return res.status(400).json({
        error: `Seed at index ${i} exceeds 32 bytes (${encoded.length} bytes)`,
      });
    }
    seedBuffers.push(encoded);
  }

  const [pda, bump] = PublicKey.findProgramAddressSync(seedBuffers, programPubkey);

  return res.status(200).json({
    pda: pda.toBase58(),
    bump,
  });
});

export default router;
