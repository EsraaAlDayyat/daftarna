// The example bill the demo builds (web and mobile) return instead of reading a real photo.
import type { RawReceipt } from "./receipt";

export const SAMPLE_RECEIPT: RawReceipt = {
  readable: true,
  restaurant: "مطعم الريم",
  currency: "JOD",
  items: [
    { name: "شاورما عربي دبل", qty: 2, unit_price: 3.75, line_total: 7.5 },
    { name: "Fattoush سلطة فتوش", qty: 1, unit_price: 2.5, line_total: 2.5 },
    { name: "حمص بيروتي", qty: 1, unit_price: 1.75, line_total: 1.75 },
    { name: "Mixed Grill مشاوي مشكلة", qty: 1, unit_price: 9.5, line_total: 9.5 },
    { name: "ليمون ونعنع", qty: 3, unit_price: 1.5, line_total: 4.5 },
  ],
  subtotal: 25.75,
  tax: 4.532,
  service: 2.575,
  delivery: 0,
  discount: 0,
  total: 32.857,
};
