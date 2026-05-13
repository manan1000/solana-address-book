export type AddressType = "wallet" | "pda";

export interface Contact {
  id: number;
  name: string;
  address: string;
  type: AddressType;
  createdAt: string;
}
