import { Contact, AddressType } from "./types";

const contacts: Contact[] = [];
let nextId = 1;

export function getAllContacts(typeFilter?: string): Contact[] {
  let result = [...contacts];
  if (typeFilter === "wallet" || typeFilter === "pda") {
    result = result.filter((c) => c.type === typeFilter);
  }
  return result.sort((a, b) => a.id - b.id);
}

export function getContactById(id: number): Contact | undefined {
  return contacts.find((c) => c.id === id);
}

export function getContactByAddress(address: string): Contact | undefined {
  return contacts.find((c) => c.address === address);
}

export function createContact(
  name: string,
  address: string,
  type: AddressType
): Contact {
  const contact: Contact = {
    id: nextId++,
    name,
    address,
    type,
    createdAt: new Date().toISOString(),
  };
  contacts.push(contact);
  return contact;
}

export function updateContact(id: number, name: string): Contact | undefined {
  const contact = contacts.find((c) => c.id === id);
  if (!contact) return undefined;
  contact.name = name;
  return contact;
}

export function deleteContact(id: number): boolean {
  const index = contacts.findIndex((c) => c.id === id);
  if (index === -1) return false;
  contacts.splice(index, 1);
  return true;
}
