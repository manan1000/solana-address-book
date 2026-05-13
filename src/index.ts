import express from "express";
import contactsRouter from "./routes/contacts";
import verifyRouter from "./routes/verify";
import pdaRouter from "./routes/pda";

const app = express();
const PORT = 3000;

app.use(express.json());

app.use("/api/contacts", contactsRouter);
app.use("/api/verify-ownership", verifyRouter);
app.use("/api/derive-pda", pdaRouter);



app.listen(PORT, () => {
  console.log(`🚀 Solana Address Book API listening on http://localhost:${PORT}`);
});

export default app;
