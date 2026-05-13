# Solana Address Book — Complete Deep Dive

---

## PART 1 — PROJECT MOTIVE

### What problem does this solve?

On the Solana blockchain, every participant (user, program, token account) is identified by a **public key** — a 32-byte value encoded in Base58 (like `9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM`). These are not human-readable. Managing them manually is error-prone.

This API acts as a **developer-facing address book** that:

1. **Stores** named contacts mapped to Solana addresses — because `Alice` is easier to remember than `9WzDXwBb...`
2. **Auto-classifies** addresses: a normal user wallet lives *on* the Ed25519 elliptic curve; Program Derived Addresses (PDAs) are *off-curve* — two completely different beasts with different rules.
3. **Derives Associated Token Accounts (ATAs)** — the canonical account where a specific wallet holds a specific SPL token. You need this address before sending tokens to anyone.
4. **Verifies signature ownership** — proves that whoever sent the `address` field also controls the private key for it, without ever seeing that private key.
5. **Derives PDAs** from arbitrary seeds — useful when building on-chain programs where you need deterministic account addresses.

**In short**: it's a cryptographic address organizer built on the primitives of the Solana ecosystem.

---

## PART 2 — CODEBASE EXPLAINED, FILE BY FILE

---

### `package.json`

This is the **npm manifest** — the birth certificate of a Node.js project.

```json
"name": "solana-address-book"        // npm package name (lowercase, hyphenated)
"version": "1.0.0"                   // Semantic version: MAJOR.MINOR.PATCH
"main": "src/index.ts"               // Entry point (only relevant if published as a library)
```

**Scripts:**
```json
"start": "tsx src/index.ts"         // Runs TypeScript DIRECTLY via tsx (no compile step needed)
"dev":   "tsx watch src/index.ts"   // Same, but restarts on file changes (like nodemon)
```

**`tsx`** is a zero-config TypeScript runner. It transpiles TypeScript on-the-fly using esbuild under the hood — far faster than `ts-node`.

**Production Dependencies:**
| Package | Why |
|---|---|
| `@solana/web3.js` | Official Solana JS SDK — gives us `PublicKey`, `findProgramAddressSync`, `isOnCurve` |
| `bs58` | Encode/decode Base58 strings (Solana's address encoding format) |
| `express` | Minimal HTTP framework for Node.js — handles routing, middleware, request/response |
| `tweetnacl` | Fast, audited cryptography library — we use it for Ed25519 signature verification |

**Dev Dependencies (only needed during development, not at runtime):**
| Package | Why |
|---|---|
| `@types/express` | TypeScript type definitions for Express |
| `@types/node` | TypeScript type definitions for Node.js built-ins |
| `tsx` | TypeScript runner |
| `typescript` | The TypeScript compiler itself |

---

### `tsconfig.json`

Controls how TypeScript behaves.

```json
"target": "ES2020"          // Compile down to ES2020 JavaScript (supports async/await, BigInt, etc.)
"module": "CommonJS"        // Output uses require()/module.exports (Node.js style)
"moduleResolution": "node"  // Resolve imports the Node.js way (look in node_modules, etc.)
"esModuleInterop": true     // Allows: import express from 'express' instead of import * as express
"strict": true              // Enables ALL strict type checks (strictNullChecks, noImplicitAny, etc.)
"outDir": "dist"            // Compiled JS goes here (we don't use this with tsx, but good practice)
"rootDir": "src"            // TypeScript source lives here
"skipLibCheck": true        // Don't type-check .d.ts files in node_modules (speeds up compilation)
"resolveJsonModule": true   // Allows: import data from './data.json'
```

---

### `src/types.ts`

This file defines the **data shapes** used across the entire application.

```typescript
export type AddressType = "wallet" | "pda";
```

This is a **union type** (also called a string literal union). A variable of type `AddressType` can only ever hold the exact string `"wallet"` or the exact string `"pda"`.  
- It is **not** a class, not an enum — it's a pure TypeScript compile-time constraint.
- If you try to assign `"bank"` to an `AddressType` variable, TypeScript will throw a compile error.
- The `export` keyword makes it importable in other files.

```typescript
export interface Contact {
  id: number;
  name: string;
  address: string;
  type: AddressType;
  createdAt: string;
}
```

An **interface** in TypeScript is a **contract** — it declares the shape an object must conform to. It does NOT generate any JavaScript at runtime; it exists purely for type checking.

| Field | Type | What it holds |
|---|---|---|
| `id` | `number` | Auto-incremented integer ID (1, 2, 3, …) |
| `name` | `string` | Human-readable label e.g. "Alice" |
| `address` | `string` | The base58 Solana public key e.g. "9WzDXwBb..." |
| `type` | `AddressType` | Either "wallet" or "pda" |
| `createdAt` | `string` | ISO 8601 timestamp e.g. "2024-01-01T12:00:00.000Z" |

**How to add an optional field to this interface:**
```typescript
export interface Contact {
  id: number;
  name: string;
  address: string;
  type: AddressType;
  createdAt: string;
  label?: string;          // The ? makes this field optional
  notes?: string;          // Can be present or absent — TypeScript won't complain either way
}
```

When consuming an optional field you must guard against `undefined`:
```typescript
if (contact.label) {
  console.log(contact.label.toUpperCase()); // safe — TS knows it's defined here
}
// OR use optional chaining:
console.log(contact.label?.toUpperCase());  // returns undefined if label is absent
```

---

### `src/solana.ts`

A single utility function that acts as the **gatekeeper** for all address inputs.

```typescript
import { PublicKey } from "@solana/web3.js";
```
Imports the `PublicKey` class from the Solana SDK. This class wraps a 32-byte public key and provides helper methods.

```typescript
export function parsePublicKey(address: string): PublicKey | null {
```
- Takes a `string` and returns either a `PublicKey` object OR `null`.
- The return type `PublicKey | null` is a union — the caller **must** check for null before using the result. TypeScript enforces this with `strict` mode on.

```typescript
  try {
    const pk = new PublicKey(address);
```
- `new PublicKey(address)` tries to decode the base58 string into 32 bytes.
- If `address` is not valid base58, not exactly 32 bytes, or contains illegal characters, this constructor **throws an error**.

```typescript
    pk.toBytes(); // throws if somehow invalid
    return pk;
```
- `toBytes()` converts the public key to a `Uint8Array` of 32 bytes.
- The comment explains this is a defensive sanity check — the constructor already validates, but calling `toBytes()` ensures the internal state is consistent.
- If no exception was thrown, we return the valid `pk` object.

```typescript
  } catch {
    return null;
  }
```
- The `catch` block has **no variable** (bare `catch`) — valid in ES2019+.
- If anything threw, we swallow the error and return `null` — signaling "invalid input" to the caller without crashing the server.

---

### `src/store.ts`

This is the **data layer** — an in-memory database.

```typescript
import { Contact, AddressType } from "./types";
```
Imports the two types defined in `types.ts` — the `Contact` shape and the `AddressType` union.

```typescript
const contacts: Contact[] = [];
```
- `Contact[]` means "an array of Contact objects".
- This array lives in **module scope** — it persists for the lifetime of the Node.js process.
- When the server restarts, all data is lost. This is intentional ("no database needed").

```typescript
let nextId = 1;
```
- A simple auto-increment counter. Every time a contact is created, this number is used as the `id` then incremented.
- Uses `let` (not `const`) because it needs to be reassigned.

---

#### `getAllContacts(typeFilter?: string): Contact[]`

```typescript
export function getAllContacts(typeFilter?: string): Contact[] {
```
- The `?` after `typeFilter` makes it an **optional parameter** — callers can omit it entirely.
- If omitted, `typeFilter` is `undefined` inside the function.

```typescript
  let result = [...contacts];
```
- **Spread operator** `[...contacts]` creates a **shallow copy** of the `contacts` array.
- Why? Because `.sort()` mutates the array in place. If we sorted `contacts` directly, the order of the master array would change. By copying first, the original stays untouched.

```typescript
  if (typeFilter === "wallet" || typeFilter === "pda") {
    result = result.filter((c) => c.type === typeFilter);
  }
```
- Only filters if the value is exactly `"wallet"` or `"pda"`. Any other value (e.g., `?type=bank`) is ignored and all contacts are returned.
- `.filter()` returns a **new array** containing only elements where the callback returns `true`.
- `(c) => c.type === typeFilter` is an **arrow function** — `c` is each contact, and we check if its `type` matches the filter.

```typescript
  return result.sort((a, b) => a.id - b.id);
```
- `.sort()` sorts **in place** and returns the sorted array.
- The comparator `(a, b) => a.id - b.id`:
  - Returns **negative** if `a.id < b.id` → `a` comes first (ascending).
  - Returns **positive** if `a.id > b.id` → `b` comes first.
  - Returns **0** if equal → no swap.

---

#### `getContactById(id: number): Contact | undefined`

```typescript
export function getContactById(id: number): Contact | undefined {
  return contacts.find((c) => c.id === id);
}
```
- `.find()` iterates the array and returns the **first element** where the callback returns `true`.
- If no element matches, `.find()` returns `undefined` — hence the return type `Contact | undefined`.

---

#### `getContactByAddress(address: string): Contact | undefined`

```typescript
export function getContactByAddress(address: string): Contact | undefined {
  return contacts.find((c) => c.address === address);
}
```
Same pattern as above — searches by address string. Used to check for **duplicate addresses** (409 conflict) before inserting.

---

#### `createContact(name, address, type): Contact`

```typescript
export function createContact(
  name: string,
  address: string,
  type: AddressType
): Contact {
  const contact: Contact = {
    id: nextId++,
```
- `nextId++` is the **post-increment** operator: use the current value of `nextId` as `id`, THEN increment `nextId` by 1.
- So if `nextId` is 3, the contact gets `id: 3` and `nextId` becomes 4.

```typescript
    name,
    address,
    type,
```
- **ES6 shorthand property names**: when variable name equals property name, you can write just `name` instead of `name: name`.

```typescript
    createdAt: new Date().toISOString(),
```
- `new Date()` creates a Date object representing the current moment.
- `.toISOString()` converts it to UTC string format: `"2024-01-15T10:30:00.000Z"`.

```typescript
  };
  contacts.push(contact);
  return contact;
}
```
- `.push()` appends the new contact to the end of the array.
- We return the created contact so the route handler can send it back in the HTTP response.

---

#### `updateContact(id: number, name: string): Contact | undefined`

```typescript
export function updateContact(id: number, name: string): Contact | undefined {
  const contact = contacts.find((c) => c.id === id);
  if (!contact) return undefined;
  contact.name = name;
  return contact;
}
```
- Finds the contact by ID.
- If not found: early return `undefined`.
- Since `contacts` holds **object references**, mutating `contact.name` directly mutates the object inside the array — no need to splice or reassign.
- Returns the mutated contact (same reference).

---

#### `deleteContact(id: number): boolean`

```typescript
export function deleteContact(id: number): boolean {
  const index = contacts.findIndex((c) => c.id === id);
```
- `.findIndex()` returns the **index** (position) of the first matching element, or `-1` if not found.

```typescript
  if (index === -1) return false;
  contacts.splice(index, 1);
  return true;
}
```
- `splice(index, 1)` removes exactly **1 element** starting at `index` from the array.
- Returns `false` if not found, `true` if deleted — a boolean signal to the route handler.

---

### `src/index.ts`

The **application entry point** — wires everything together.

```typescript
import express from "express";
import contactsRouter from "./routes/contacts";
import verifyRouter from "./routes/verify";
import pdaRouter from "./routes/pda";
```
Named imports of `express` and the three router modules.

```typescript
const app = express();
```
Creates the Express application instance. `app` is an object with methods like `.use()`, `.get()`, `.listen()`, etc.

```typescript
const PORT = 3000;
```
A constant for the port number. Using a constant instead of hardcoding `3000` every time makes it easy to change.

```typescript
app.use(express.json());
```
**Middleware** registration. `express.json()` is a built-in middleware that:
1. Reads the raw HTTP request body
2. Parses it as JSON
3. Makes the parsed object available at `req.body`

Without this line, `req.body` would be `undefined` for all POST/PUT requests.

```typescript
app.use("/api/contacts", contactsRouter);
app.use("/api/verify-ownership", verifyRouter);
app.use("/api/derive-pda", pdaRouter);
```
**Mounts routers** at path prefixes. When a request comes in to `/api/contacts/5`, Express strips the `/api/contacts` prefix and passes `/5` to `contactsRouter` — which then matches its `/:id` route.

```typescript
app.get("/", (_req, res) => {
  res.json({ status: "ok", message: "Solana Address Book API" });
});
```
A simple health-check endpoint. The underscore prefix `_req` is a **convention** meaning "I know this parameter exists but I intentionally don't use it."

```typescript
app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});
```
A **catch-all middleware** (no path prefix) that only runs if no previous route matched. It sends 404 for any unknown URL. The order matters — this must be registered AFTER all routes.

```typescript
app.listen(PORT, () => {
  console.log(`🚀 Solana Address Book API listening on http://localhost:${PORT}`);
});
```
- `app.listen()` starts the HTTP server and binds it to port 3000.
- The callback (arrow function) runs once when the server is ready.
- The template literal `` `...${PORT}...` `` interpolates the `PORT` variable into the string.

```typescript
export default app;
```
Exports the app instance — useful for unit testing (you can import `app` and use `supertest` without starting a real server).

---

### `src/routes/contacts.ts`

The largest file — handles all 5 CRUD operations plus ATA derivation.

```typescript
const router = Router();
```
Creates an Express **Router** instance — a mini-app that handles a sub-set of routes. It gets mounted at `/api/contacts` in `index.ts`.

---

#### `POST /` → Add Contact

```typescript
router.post("/", (req: Request, res: Response) => {
  const { name, address } = req.body;
```
**Destructuring** from `req.body` — extracts `name` and `address` from the JSON body into local `const` variables.

```typescript
  if (!name || typeof name !== "string" || name.trim() === "") {
```
Triple guard:
- `!name` → catches `null`, `undefined`, `0`, `""`, `false`
- `typeof name !== "string"` → catches numbers, arrays, objects
- `name.trim() === ""` → catches strings that are only spaces like `"   "`

```typescript
  const pubkey = parsePublicKey(address);
  if (!pubkey) {
    return res.status(400).json({ error: "Invalid Solana address" });
  }
```
Calls the utility from `solana.ts`. If it returns `null`, the address is invalid → 400 Bad Request.

```typescript
  const existing = getContactByAddress(pubkey.toBase58());
  if (existing) {
    return res.status(409).json({ error: "Address already exists" });
  }
```
- `pubkey.toBase58()` normalizes the address (handles edge cases where input could be uppercase, etc.)
- 409 Conflict is the correct HTTP status for "this resource already exists."

```typescript
  const isOnCurve = PublicKey.isOnCurve(pubkey.toBytes());
  const type = isOnCurve ? "wallet" : "pda";
```
**The core classification logic:**
- `pubkey.toBytes()` → `Uint8Array` of 32 bytes
- `PublicKey.isOnCurve(bytes)` → checks if the point lies on the Ed25519 curve
- **Ternary operator**: if on curve → `"wallet"`, else → `"pda"`

```typescript
  const contact = createContact(name.trim(), pubkey.toBase58(), type);
  return res.status(201).json(contact);
```
- `name.trim()` strips leading/trailing whitespace before storing.
- 201 Created is the correct HTTP status for successful resource creation.

---

#### `GET /` → List Contacts

```typescript
  const typeFilter = req.query.type as string | undefined;
```
- `req.query` is an object of URL query parameters. For `?type=wallet`, this gives `req.query.type === "wallet"`.
- `as string | undefined` is a **type assertion** — we tell TypeScript "trust me, this is a string or undefined." It's needed because Express types `req.query` values as `string | string[] | ParsedQs | ParsedQs[] | undefined`.

---

#### `GET /:id` → Get Contact by ID

```typescript
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
```
- `req.params.id` is always a **string** (URL params are always strings).
- `parseInt("5", 10)` converts `"5"` to integer `5` in base 10.
- If someone sends `/api/contacts/abc`, `parseInt("abc", 10)` returns `NaN` — caught by `isNaN()`.

---

#### `POST /:id/derive-ata` → Derive Associated Token Account

```typescript
  const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
  const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
```
Well-known, immutable program IDs on Solana mainnet. These are public constants used by all SPL token operations.

```typescript
  const [ata] = PublicKey.findProgramAddressSync(
    [
      ownerPubkey.toBuffer(),
      TOKEN_PROGRAM_ID.toBuffer(),
      mintPubkey.toBuffer(),
    ],
    ASSOCIATED_TOKEN_PROGRAM_ID
  );
```
- `findProgramAddressSync` hashes the seeds and program ID together to produce a **deterministic off-curve address** (the ATA).
- The specific seed order `[owner, tokenProgram, mint]` is the standard ATA derivation formula.
- Returns `[PublicKey, number]` — we destructure only the first element `[ata]`, discarding the bump.
- `.toBuffer()` converts each `PublicKey` to a Node.js `Buffer` (equivalent to a byte array).

---

### `src/routes/verify.ts`

Verifies that a Solana wallet signed a specific message.

```typescript
import nacl from "tweetnacl";
import bs58 from "bs58";
```
- `nacl` provides low-level cryptographic primitives.
- `bs58` provides Base58 encoding/decoding (Solana/Bitcoin's encoding format — avoids ambiguous characters like 0/O/l/I).

```typescript
  let sigBytes: Uint8Array;
  try {
    sigBytes = bs58.decode(signature);
  } catch {
    return res.status(400).json({ error: "Invalid signature encoding (expected base58)" });
  }
```
- Declares `sigBytes` with `let` (not `const`) because it's assigned inside a `try` block.
- `bs58.decode()` throws if the string is not valid Base58.
- Try-catch isolates that specific failure reason.

```typescript
  if (sigBytes.length !== 64) {
    return res.status(400).json({ error: "Invalid signature length (expected 64 bytes)" });
  }
```
Ed25519 signatures are always exactly **64 bytes**. This guards against someone passing a valid Base58 string that decodes to the wrong length.

```typescript
  const messageBytes = new TextEncoder().encode(message);
```
`TextEncoder` is a Web API (also available in Node.js 11+) that converts a JavaScript string to `Uint8Array` using **UTF-8 encoding**. This is what the signer would have done before signing.

```typescript
  const publicKeyBytes = pubkey.toBytes();
  const valid = nacl.sign.detached.verify(messageBytes, sigBytes, publicKeyBytes);
```
- `nacl.sign.detached.verify(message, signature, publicKey)` — all three are `Uint8Array`.
- Returns `true` if the signature is mathematically valid for this message and public key, `false` otherwise.
- "Detached" means the signature is separate from the message (as opposed to `nacl.sign` which prepends the signature to the message).

```typescript
  return res.status(200).json({ valid });
```
Shorthand for `{ valid: valid }` — same variable name as the property name.

---

### `src/routes/pda.ts`

Derives a Program Derived Address from arbitrary seeds.

```typescript
  const seedBuffers: Buffer[] = [];
  for (let i = 0; i < seeds.length; i++) {
    const seed = seeds[i];
```
A classic **C-style for loop**:
- `let i = 0` — initializer: start index
- `i < seeds.length` — condition: continue while index is in-bounds
- `i++` — increment: move to next index

```typescript
    const encoded = Buffer.from(seed, "utf-8");
    if (encoded.length > 32) {
```
- `Buffer.from(seed, "utf-8")` converts the string to bytes using UTF-8 encoding.
- **Why 32 bytes?** Solana's PDA derivation algorithm enforces a max seed size of 32 bytes per seed. If you exceed that, `findProgramAddressSync` throws internally. We validate upfront for a cleaner error message.

```typescript
    seedBuffers.push(encoded);
```
Appends the validated `Buffer` to the growing array.

```typescript
  const [pda, bump] = PublicKey.findProgramAddressSync(seedBuffers, programPubkey);
```
- This time we destructure **both** return values:
  - `pda` — the derived off-curve public key
  - `bump` — an integer (0–255) that was appended internally to push the result off-curve. Essential for on-chain programs to recreate the PDA.

---

## PART 3 — AI INTERVIEWER: 30-MINUTE GRILLING SESSION

> *These questions escalate in difficulty. A good candidate answers Q1–10 confidently, Q11–18 with some thought, and Q19–25 only if they've gone deep.*

---

### 🟢 WARM-UP (Minutes 0–5)

**Q1.** Walk me through what happens — step by step — when `POST /api/contacts` is called with body `{ name: "Alice", address: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM" }`. Mention every function that runs.

**Q2.** In `types.ts`, you have:
```typescript
export type AddressType = "wallet" | "pda";
```
What is this called? What's the difference between this and an `enum`? Can you add `"multisig"` to it? Show me.

**Q3.** What is the `Contact` interface? Does it generate any JavaScript code? What happens if you try to create an object like `{ id: 1, name: "x" }` and assign it to a variable typed as `Contact`?

**Q4.** The `store.ts` file declares `const contacts: Contact[] = []` at module level. What does "module level" mean in Node.js? What is the lifetime of this array?

**Q5.** Explain `nextId++` on line 29 of `store.ts`. What's the difference between `nextId++` and `++nextId`?

---

### 🟡 INTERMEDIATE (Minutes 5–15)

**Q6.** In `getAllContacts`, you write `let result = [...contacts]`. Why not `let result = contacts`? What is a shallow copy vs a deep copy, and does it matter here?

**Q7.** The `.sort()` comparator is `(a, b) => a.id - b.id`. Explain how JavaScript's sort algorithm uses this comparator. What would happen if you returned `b.id - a.id` instead?

**Q8.** In `store.ts`, `updateContact` mutates the object directly (`contact.name = name`) without splicing or re-assigning the array. Why does this work? What JavaScript concept makes this possible?

**Q9.** Why does `deleteContact` use `findIndex` + `splice` instead of `filter`? What's the trade-off?

**Q10.** In `contacts.ts` line 45:
```typescript
const typeFilter = req.query.type as string | undefined;
```
What is `as` in TypeScript? Is this safe? What could go wrong? How would you make this safer?

**Q11.** Explain `parseInt(req.params.id, 10)`. Why do we pass `10` as the second argument? What happens without it? Give an example where omitting `10` causes a bug.

**Q12.** In `parsePublicKey`, the catch block is:
```typescript
} catch {
```
with no variable. Is this valid JavaScript? What version introduced this? What would you write if you needed to log the error?

**Q13.** Explain the ATA seed order: `[owner, tokenProgram, mint]`. Why does order matter? What happens if you swap mint and owner?

**Q14.** In `verify.ts`, why do we check `sigBytes.length !== 64` AFTER decoding from Base58? Why not check the string length directly?

**Q15.** `nacl.sign.detached.verify` vs `nacl.sign.open` — what's the conceptual difference? When would you use each?

---

### 🔴 ADVANCED (Minutes 15–25)

**Q16.** `PublicKey.isOnCurve` — which curve are we talking about? Explain what Ed25519 is. Why does being off-curve make an address a PDA? What's the security property that matters here?

**Q17.** `findProgramAddressSync` keeps trying different bump values. In pseudocode, describe its algorithm. What's the `bump` returned value and why do on-chain programs need it?

**Q18.** In `index.ts`:
```typescript
app.use(express.json());
```
If you moved this line AFTER the route registrations, what would break and why? Explain the Express middleware pipeline execution order.

**Q19.** The in-memory store is a module-level array. If this server runs with 4 worker processes (via Node.js `cluster` module), what bug occurs? How would you fix it without adding a database?

**Q20.** Look at `POST /api/contacts`. There's a potential **TOCTOU (Time-of-Check-Time-of-Use) race condition**. Describe it. Does it matter in single-threaded Node.js? Would it matter if you moved to a database?

**Q21.** The `Contact` interface has `createdAt: string`. Is storing timestamps as ISO strings a good idea? What's the alternative? What can go wrong when comparing two ISO timestamp strings with `<` or `>`?

**Q22.** Add an optional `notes` field to the `Contact` interface AND update `createContact` in `store.ts` to accept it as an optional parameter. Write the code changes. How does the caller handle passing it vs omitting it?

**Q23.** You use `bs58` to decode the signature in `verify.ts`. But the `@solana/web3.js` package also exports a `bs58` encoder internally. Why didn't we use that, and would it be correct to do so?

---

### 🔴🔴 BRUTAL (Minutes 25–30)

**Q24.** Walk me through the **full cryptographic proof of ownership** flow: what does a Solana wallet do to sign a message? What mathematical operation does `nacl.sign.detached.verify` perform? Why can't someone fake a signature without the private key?

**Q25.** The `export default app` at the bottom of `index.ts` — if you wrote a test file that imports and uses this, does it start the HTTP server? How would you restructure the code to allow tests to import `app` *without* calling `app.listen()`?

---

### 💡 BONUS CONCEPTUAL QUESTIONS

**B1.** We store `address` as the base58 string. What's one scenario where two different input strings could refer to the same address? (Hint: think about what `pubkey.toBase58()` normalizes.)

**B2.** Why is the 404 catch-all middleware added with `app.use()` and not `app.get("*")`?

**B3.** If a user sends `?type=WALLET` (uppercase), the filter silently returns all contacts. Is this a bug or a feature? How would you fix it with one line?

---

*Good luck! A strong candidate knows every line of their own code cold.*
