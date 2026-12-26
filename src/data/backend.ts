// The contract lives in @daftarna/core/backend so the mobile app shares it.
// The web fills in its platform types: the reCAPTCHA holder element and the photo as a Blob.
import type { Backend as CoreBackend } from "@daftarna/core/backend";

export type { Bill, Contact, Group, JoinRequest, NewBill, Order, PhoneSignIn, PushState, TxnComment, Unsub } from "@daftarna/core/backend";
export type Backend = CoreBackend<HTMLElement, Blob>;
