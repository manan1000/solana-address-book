import { Router, Request, Response } from "express";
import { PublicKey } from "@solana/web3.js";
import {
  getAllContacts,
  getContactById,
  getContactByAddress,
  createContact,
  updateContact,
  deleteContact,
} from "../store";
import { parsePublicKey } from "../solana";

const router = Router();

// POST /api/contacts
router.post("/", (req: Request, res: Response) => {
  const { name, address } = req.body;

  if (!name || typeof name !== "string" || name.trim() === "") {
    return res.status(400).json({ error: "Missing or invalid field: name" });
  }
  if (!address || typeof address !== "string") {
    return res.status(400).json({ error: "Missing or invalid field: address" });
  }

  const pubkey = parsePublicKey(address);
  if (!pubkey) {
    return res.status(400).json({ error: "Invalid Solana address" });
  }

  const existing = getContactByAddress(pubkey.toBase58());
  if (existing) {
    return res.status(409).json({ error: "Address already exists" });
  }

  const isOnCurve = PublicKey.isOnCurve(pubkey.toBytes());
  const type = isOnCurve ? "wallet" : "pda";

  const contact = createContact(name.trim(), pubkey.toBase58(), type);
  return res.status(201).json(contact);
});

// GET /api/contacts
router.get("/", (req: Request, res: Response) => {
  const typeFilter = req.query.type as string | undefined;
  const contacts = getAllContacts(typeFilter);
  return res.status(200).json(contacts);
});

// GET /api/contacts/:id
router.get("/:id", (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: "Invalid ID" });
  }
  const contact = getContactById(id);
  if (!contact) {
    return res.status(404).json({ error: "Contact not found" });
  }
  return res.status(200).json(contact);
});

// PUT /api/contacts/:id
router.put("/:id", (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: "Invalid ID" });
  }

  const { name } = req.body;
  if (!name || typeof name !== "string" || name.trim() === "") {
    return res.status(400).json({ error: "Missing or invalid field: name" });
  }

  const contact = updateContact(id, name.trim());
  if (!contact) {
    return res.status(404).json({ error: "Contact not found" });
  }
  return res.status(200).json(contact);
});

// DELETE /api/contacts/:id
router.delete("/:id", (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: "Invalid ID" });
  }
  const deleted = deleteContact(id);
  if (!deleted) {
    return res.status(404).json({ error: "Contact not found" });
  }
  return res.status(200).json({ message: "Contact deleted" });
});

// POST /api/contacts/:id/derive-ata
router.post("/:id/derive-ata", (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    return res.status(400).json({ error: "Invalid ID" });
  }

  const contact = getContactById(id);
  if (!contact) {
    return res.status(404).json({ error: "Contact not found" });
  }

  const { mintAddress } = req.body;
  if (!mintAddress || typeof mintAddress !== "string") {
    return res.status(400).json({ error: "Missing or invalid field: mintAddress" });
  }

  const mintPubkey = parsePublicKey(mintAddress);
  if (!mintPubkey) {
    return res.status(400).json({ error: "Invalid mint address" });
  }

  const TOKEN_PROGRAM_ID = new PublicKey(
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
  );
  const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey(
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
  );

  const ownerPubkey = new PublicKey(contact.address);

  const [ata] = PublicKey.findProgramAddressSync(
    [
      ownerPubkey.toBuffer(),
      TOKEN_PROGRAM_ID.toBuffer(),
      mintPubkey.toBuffer(),
    ],
    ASSOCIATED_TOKEN_PROGRAM_ID
  );

  return res.status(200).json({
    ata: ata.toBase58(),
    owner: contact.address,
    mint: mintPubkey.toBase58(),
  });
});

export default router;
