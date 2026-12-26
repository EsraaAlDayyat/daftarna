// End-to-end check of the demo build at phone size (390×844), with screenshots.
//
//   npm run build && npx vite preview --port 4173
//   npm run test:e2e -- http://localhost:4173/ e2e/shots
//
// Uses Playwright's Chromium. Set CHROMIUM_PATH to use a different binary.
// UI selectors are in Arabic because they match the app's labels.
import { chromium } from "@playwright/test";
import fs from "fs";

const URL = process.argv[2] ?? "http://localhost:4173/";
const OUT = process.argv[3] ?? "e2e/shots";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: process.env.CHROMIUM_PATH ? ["--no-sandbox"] : [],
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ar-JO",
});
// Keep the walkthrough on the page: offer WhatsApp/SMS in the panel instead of opening them
await ctx.addInitScript(() => { try { if (!localStorage.getItem("daftarna-notify-via")) localStorage.setItem("daftarna-notify-via", "ask"); } catch { /* */ } });

const errors = [];
let step = 0;
function check(cond, okMsg, failMsg = okMsg) {
  if (cond) console.log(`✓ ${okMsg}`);
  else { console.error(`✗ ${failMsg}`); process.exitCode = 1; }
}
const shot = async (p, name) => {
  await p.waitForTimeout(350);
  await p.screenshot({ path: `${OUT}/${String(++step).padStart(2, "0")}-${name}.png` });
};
const noHorizontalScroll = async (p, where) => {
  const extra = await p.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, ...[...document.querySelectorAll(".sheet")].map((s) => s.scrollWidth)) - innerWidth);
  check(extra <= 1, `no horizontal scroll: ${where}`, `horizontal scroll (${extra}px): ${where}`);
};
const watchErrors = (p, who) => {
  p.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${who}: ${m.text()}`); });
};
const text = (p, sel) => p.locator(sel).innerText();
const toFils = (s) => Math.round(parseFloat(
  s.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace("٫", ".").replace(/[^\d.]/g, "")) * 1000);

async function signIn(p, phone, name) {
  await p.getByLabel("رقم الهاتف").fill(phone);
  await p.getByRole("button", { name: "إرسال رمز التأكيد" }).click();
  await p.getByLabel("رمز التأكيد").fill("123456");
  await p.getByRole("button", { name: "تأكيد" }).click();
  await p.getByLabel("الاسم", { exact: true }).fill(name);
  await p.getByRole("button", { name: "ابدأ الآن" }).click();
  await p.locator(".wrap").waitFor({ state: "attached" });
}

// ───────── Sara: sign in ─────────
const sara = await ctx.newPage();
watchErrors(sara, "sara");
await sara.goto(URL);
await sara.getByRole("button", { name: "إرسال رمز التأكيد" }).waitFor();
await shot(sara, "login");

await sara.getByLabel("رقم الهاتف").fill("123");
await sara.getByRole("button", { name: "إرسال رمز التأكيد" }).click();
check(await sara.getByText("الرقم غير صحيح").isVisible(), "rejects an invalid phone number");

await sara.getByLabel("رقم الهاتف").fill("0791111111");
await sara.getByRole("button", { name: "إرسال رمز التأكيد" }).click();
await sara.getByLabel("رمز التأكيد").fill("000000");
await sara.getByRole("button", { name: "تأكيد" }).click();
check(await sara.getByText("الرمز غير صحيح").isVisible(), "rejects a wrong code");

await sara.getByLabel("رمز التأكيد").fill("123456");
await sara.getByRole("button", { name: "تأكيد" }).click();
await sara.getByLabel("الاسم", { exact: true }).fill("سارة");
await shot(sara, "name");
const nameRing = await sara.locator(".field-ic").evaluate((el) => getComputedStyle(el).boxShadow);
check(/0px 0px 0px 2px/.test(nameRing), "the name field shows a focus ring", `no focus ring on the name field (box-shadow: ${nameRing})`);
await sara.getByRole("button", { name: "ابدأ الآن" }).click();
await sara.locator(".welcome").waitFor();
check(await sara.getByRole("navigation").getByRole("button", { name: /ملخص الحساب/ }).getAttribute("aria-current") === "page", "the app opens on the summary");
check(await sara.locator(".fab").isVisible(), "a quick '+' button is always at hand");
await shot(sara, "empty-home");
check(await sara.locator(".welcome").isVisible(), "a new user sees the 3-step welcome");
check(true, "sign-in flow");

// ───────── Add friends and a manual entry ─────────
// The two sides of a debt in the entry form: «لي» (they owe me) and «عليّ» (I owe them)
const side = (p, mine) => p.getByRole("group", { name: "دين جديد" }).getByRole("button", { name: mine ? /^لي/ : /^عليّ/ });
const tab = (p, name) => p.getByRole("navigation").getByRole("button", { name }).click();
await tab(sara, /جهات الاتصال/);
for (const [name, phone] of [["أحمد", "0782222222"], ["لينا", "077 333 3333"]]) {
  await sara.getByRole("button", { name: "إضافة صديق" }).click();
  await sara.getByLabel("الاسم", { exact: true }).fill(name);
  await sara.getByLabel("رقم الهاتف", { exact: true }).fill(phone);
  if (name === "أحمد") await shot(sara, "add-friend");
  await sara.getByRole("button", { name: "حفظ", exact: true }).click();
  await sara.getByRole("dialog").getByRole("heading", { name }).waitFor();
  if (name === "لينا") break;

  await side(sara, true).click();
  await sara.getByLabel("المبلغ (د.أ)").fill("10");
  await sara.getByLabel("على شو؟").fill("تكسي");
  await sara.getByRole("button", { name: "تسجيل", exact: true }).click();
  await sara.getByText("التطبيق مش عند أحمد. تبعت رسالة لـأحمد؟").waitFor();
  const href = await sara.getByRole("dialog").getByRole("link", { name: "إرسال عبر واتساب" }).getAttribute("href");
  check(href.startsWith("https://wa.me/962782222222?text="), "WhatsApp link uses the international number", `bad WhatsApp link: ${href}`);
  await shot(sara, "friend-after-entry");
  await sara.getByRole("button", { name: "حسنًا" }).click();
  await sara.getByRole("button", { name: /إضافة تعليق/ }).first().click();
  await sara.getByRole("textbox", { name: /اكتب تعليق/ }).fill("رجّعهم الخميس 🙏");
  await sara.getByRole("button", { name: "إرسال", exact: true }).click();
  await sara.locator(".bubble.mine", { hasText: "رجّعهم الخميس" }).waitFor();
  await shot(sara, "comment");
  check(true, "can comment on an entry");

  // "تم الدفع" next to one item: only that item is marked paid
  await side(sara, true).click();
  await sara.getByLabel("المبلغ (د.أ)").fill("4");
  await sara.getByLabel("على شو؟").fill("شاورما");
  await sara.getByRole("button", { name: "تسجيل", exact: true }).click();
  await sara.getByRole("button", { name: "حسنًا" }).click();
  check(await sara.locator(".entry", { hasText: "شاورما" }).locator(".pay-toggle:not(.paid)").isVisible(), "each debt shows a 'لم يُدفع' icon");
  await sara.locator(".entry", { hasText: "شاورما" }).getByRole("button", { name: /لم يُدفع/ }).click();
  await sara.locator(".entry.is-paid", { hasText: "شاورما" }).waitFor();
  check(await sara.locator(".entry.is-paid", { hasText: "شاورما" }).locator(".pay-toggle.paid").isVisible(), "one tap turns it into 'تم الدفع'");
  check(await sara.locator(".entry", { hasText: "تكسي" }).getByRole("button", { name: /لم يُدفع/ }).isVisible(), "other items stay open");
  check((await text(sara, ".big-bal .amt")).includes("10"), "the balance only drops by the paid item");
  await shot(sara, "friend-paid-item");
  await sara.getByRole("button", { name: "إغلاق" }).click();
}
await sara.getByRole("button", { name: "إغلاق" }).click();
await shot(sara, "home-two-friends");
const friendRow = await text(sara, ".frow:has-text('أحمد') .cmeta");
check(friendRow.includes("078 222 2222"), "contacts list shows Ahmad's number", `row: ${friendRow}`);
check((await sara.locator(".frow:has-text('لينا')").count()) === 1, "friends tab lists Lina too");
await tab(sara, /ملخص الحساب/);
const ahmadRow = await text(sara, ".acc.in .row:has-text('أحمد') .bal");
check(ahmadRow.includes("10 د.أ"), "Ahmad is under 'owed to me' with his amount", `Ahmad's row: ${ahmadRow}`);
check((await text(sara, ".acc.in .acc-sum")).includes("10"), "total owed to me");
const openAmt = await text(sara, ".open-items .oi-row:has-text('تكسي') .num");
check(openAmt.startsWith("لك "), "open debts say 'لك' next to the amount, not colour alone", `open debt amount: ${openAmt}`);
await tab(sara, /مجموعاتي/);

// ───────── Create a group and add both friends ─────────
await sara.locator(".gtile.new").click();
await sara.getByLabel("اسم المجموعة").fill("الشلة");
await sara.getByRole("radio", { name: "🍕" }).click();
await shot(sara, "new-group");
await sara.getByRole("button", { name: "إنشاء المجموعة" }).click();
await sara.getByRole("dialog").getByRole("heading", { name: "الشلة" }).waitFor();
check(await sara.getByRole("button", { name: "أضف شخصًا لتقسيم الفاتورة" }).isDisabled(), "can't split in a group with nobody else");
const inviteUrl = "http://" + (await text(sara, ".invite-link"));
check(/[?&]join=/.test(inviteUrl), "group has an invite link", `invite link: ${inviteUrl}`);
for (const [name, phone] of [["أحمد", "0782222222"], ["لينا", "0773333333"]]) {
  await sara.getByRole("button", { name: "+ إضافة", exact: true }).click();
  await sara.getByLabel("الاسم", { exact: true }).fill(name);
  await sara.getByLabel("رقم الهاتف", { exact: true }).fill(phone);
  await sara.getByRole("button", { name: "حفظ", exact: true }).click();
  await sara.getByRole("dialog").getByRole("heading", { name: "الشلة" }).waitFor();
}
await shot(sara, "group");
check((await sara.getByRole("dialog").locator(".row").count()) === 3, "group lists me and the two friends");

// ───────── Split a bill inside the group ─────────
await sara.getByRole("dialog").getByRole("button", { name: "إضافة عملية" }).click();
await shot(sara, "operation-types");
check((await sara.locator(".op-type").count()) === 5, "five operation types: bill, gift, trip, shared expense, one-to-one debt");
await sara.locator(".op-type", { hasText: "فاتورة" }).click();
await shot(sara, "split-source");
await noHorizontalScroll(sara, "split source");
const onePixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
await sara.locator("input[type=file]").nth(1).setInputFiles({ name: "bill.png", mimeType: "image/png", buffer: onePixelPng });
await sara.getByText("جارٍ قراءة الفاتورة").first().waitFor();
await shot(sara, "split-reading");
await sara.getByRole("heading", { name: "الأصناف" }).waitFor();
await shot(sara, "split-items");
await noHorizontalScroll(sara, "split items");
const total = await text(sara, ".sumline.total");
check(total.includes("32.857"), "sample receipt total is 32.857", `total: ${total}`);

await sara.getByLabel("سعر حمص بيروتي").fill("2");
check(await sara.locator(".warn").isVisible(), "warns when items don't add up to the printed total");
await sara.getByLabel("سعر حمص بيروتي").fill("1.750");
check((await sara.locator(".warn").count()) === 0, "warning clears after the fix");

// A second photo that can't be read must not leave the first bill on screen
const billPhoto = { name: "bill.png", mimeType: "image/png", buffer: onePixelPng };
const again = async () => {
  await sara.getByRole("dialog").getByRole("button", { name: "رجوع" }).click();
  await sara.locator("input[type=file]").nth(1).setInputFiles(billPhoto);
};
await sara.evaluate(() => { // the demo reader waits 1200 ms: make that wait fail
  window.__setTimeout = window.setTimeout;
  window.setTimeout = (f, ms, ...a) => { if (ms === 1200) throw new Error("reader down"); return window.__setTimeout(f, ms, ...a); };
});
await again();
await sara.getByText("تعذّرت قراءة الفاتورة").first().waitFor();
check(await sara.locator("#rest").inputValue() === "" && (await sara.locator(".item-edit").count()) === 1 && await sara.locator("#ex-tax").inputValue() === "",
  "an unreadable second photo clears the first bill");
await sara.evaluate(() => { window.setTimeout = window.__setTimeout; });
await again();
await sara.getByLabel("سعر حمص بيروتي").waitFor();

await sara.getByRole("button", { name: "التالي: الحاضرون" }).click();
check(await sara.getByRole("button", { name: "أحمد", exact: true }).getAttribute("aria-pressed") === "true", "group members start as present");
await sara.getByRole("button", { name: "+ شخص جديد" }).click();
await sara.getByLabel("الاسم", { exact: true }).fill("عمر");
await sara.getByLabel("رقم الهاتف", { exact: true }).fill("0794444444");
await sara.getByRole("button", { name: "إضافة", exact: true }).click();
await shot(sara, "split-people");
await sara.getByRole("button", { name: "التالي: من طلب ماذا" }).click();
await shot(sara, "split-assign-empty");

const item = (n) => sara.locator(".assign", { hasText: n });
await item("شاورما").getByRole("button", { name: "أنا" }).click();
await item("شاورما").getByRole("button", { name: "أحمد" }).click();
await item("Fattoush").getByRole("button", { name: "الجميع" }).click();
await item("حمص").getByRole("button", { name: "لينا" }).click();
await item("حمص").getByRole("button", { name: "عمر" }).click();
await sara.getByRole("button", { name: /متبقٍّ/ }).click();
check((await sara.locator(".assign.missing").count()) === 2, "highlights unassigned items");
await item("Mixed Grill").getByRole("button", { name: "عمر" }).click();
await item("ليمون").getByRole("button", { name: "الجميع" }).click();
await shot(sara, "split-assign");
await noHorizontalScroll(sara, "who had what");

await sara.getByRole("button", { name: "التالي: حصة كل شخص" }).click();
await shot(sara, "split-summary");
const shares = await sara.locator(".share-row .amt").allInnerTexts();
const sum = shares.map(toFils).reduce((a, b) => a + b, 0);
check(sum === 32857, `on-screen shares add up to the bill (${shares.join(" + ")})`, `shares sum to ${sum}, expected 32857`);
await sara.getByRole("button", { name: "تأكيد وتسجيل" }).click();
await sara.getByRole("heading", { name: "تم التسجيل ✓" }).waitFor();
await shot(sara, "split-done");
const waButtons = await sara.getByRole("link", { name: /إرسال واتساب إلى/ }).count();
check(waButtons === 3, "WhatsApp button for each of the three", `WhatsApp buttons: ${waButtons}`);
await sara.getByRole("button", { name: "عرض ملخص الحساب" }).click();
await sara.locator(".acc.in .row").first().waitFor();
const owedRows = await sara.locator(".acc.in .row").allInnerTexts();
check(["أحمد", "لينا", "عمر"].every((n) => owedRows.some((r) => r.includes(n))), "after the split, the accounts tab lists everyone who owes me", `rows: ${owedRows.join(" | ")}`);

// ───────── Group order: write who wants what, then the bill assigns itself ─────────
await tab(sara, /مجموعاتي/);
await sara.locator(".gtile", { hasText: "الشلة" }).click();
await sara.getByRole("button", { name: "طلب", exact: true }).click();
await sara.getByLabel(/طلب أنا/).fill("شاورما");
await sara.getByLabel("طلب أحمد").fill("شاورما وليمون");
await sara.getByLabel("طلب لينا").fill("فتوش وحمص ومشاوي");
await sara.getByLabel("طلب لينا").blur();
await sara.waitForTimeout(300);
await shot(sara, "order");
await sara.getByRole("button", { name: /رفع الفاتورة/ }).click();
await sara.locator("input[type=file]").nth(1).setInputFiles({ name: "bill.png", mimeType: "image/png", buffer: onePixelPng });
await sara.getByRole("heading", { name: "الأصناف" }).waitFor();
check(await sara.getByText("طابقنا الأصناف مع الطلبات").isVisible(), "says the items were matched to the order");
await sara.getByRole("button", { name: "التالي: الحاضرون" }).click();
check((await sara.locator(".people .pchip[aria-pressed=true]").count()) === 3, "everyone who ordered starts as present");
await sara.getByRole("button", { name: "التالي: من طلب ماذا" }).click();
await shot(sara, "order-assign");
const pressed = async (item, who) => (await sara.locator(".assign", { hasText: item }).getByRole("button", { name: who, exact: true }).getAttribute("aria-pressed")) === "true";
check(await pressed("شاورما", "أنا") && await pressed("شاورما", "أحمد") && await pressed("Mixed Grill", "لينا") && await pressed("ليمون", "أحمد"),
  "each item is already assigned to whoever ordered it");
check((await sara.getByRole("button", { name: /متبقٍّ/ }).count()) === 0, "nothing left to assign");
await sara.getByRole("button", { name: "التالي: حصة كل شخص" }).click();
await sara.getByRole("button", { name: "تأكيد وتسجيل" }).click();
await sara.getByRole("button", { name: "عرض ملخص الحساب" }).click();
await tab(sara, /مجموعاتي/);
await sara.locator(".gtile", { hasText: "الشلة" }).click();
check(/مقسّمة/.test(await sara.getByRole("dialog").locator(".orders .row", { hasText: /طلب (السبت|الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة)/ }).innerText()), "the order shows it's split once its bill is recorded");

// ───────── Outing: everyone writes what they paid, split equally among those who came ─────────
await shot(sara, "group-foot");
await sara.getByRole("button", { name: "إضافة عملية" }).click();
await sara.locator(".op-type", { hasText: "طلعة أو رحلة" }).click();
await sara.getByRole("button", { name: /دفع أكثر من شخص/ }).click();
await sara.getByLabel("اسم الطلعة").fill("مزرعة دبين");
await sara.getByLabel("اسم الطلعة").blur();
await sara.getByLabel(/ما دفعه أنا/).fill("40 مزرعة + 20 لحمة");
check(await sara.getByText("المجموع: 60").first().isVisible(), "itemized amounts are added up as you type");
await sara.getByLabel("ما دفعه أحمد").fill("30");
await sara.getByLabel("ما دفعه أحمد").blur();
await sara.locator(".paid-line", { hasText: "لينا" }).getByRole("button", { name: "لم يحضر" }).click();
await sara.waitForTimeout(300);
check(await sara.locator(".paid-line.off", { hasText: "لينا" }).isVisible(), "someone can be marked as not coming");
await shot(sara, "outing");
await sara.getByRole("button", { name: /احسب الطلعة/ }).click();
check((await sara.locator(".outing-row input:checked").count()) === 2, "only people who wrote an amount start as present");
const ahmadRel = await sara.locator(".outing-row", { hasText: "أحمد" }).locator(".rel").innerText();
check(/لك 15/.test(ahmadRel), "90 split on two: Ahmad owes me 15", ahmadRel);
{
  const mine = (await sara.locator(".my-outing").innerText()).replace(/[\u200e\u200f\u2066-\u2069\u00a0]/g, " ");
  check(/لك\s+15 د\.أ/.test(mine), "my own share card shows I get 15 back", `my share card: ${mine}`);
}
check(await sara.getByRole("heading", { name: "احسب الطلعة" }).isVisible(), "calc step is open");
await shot(sara, "outing-calc");
await sara.getByRole("button", { name: "اعتماد الحسبة" }).click();
await sara.getByText("سُجّلت المبالغ في ملخص الحساب").waitFor();
check((await sara.locator(".share-row").count()) === 1, "a message for each other attendee");
check((await sara.locator(".share-row a").first().getAttribute("href")).includes(encodeURIComponent("مزرعة دبين")), "the message uses the outing's new name");
await sara.getByRole("button", { name: "عرض ملخص الحساب" }).click();
await sara.getByRole("dialog", { name: "الشلة" }).waitFor();
await sara.waitForTimeout(300);
check(/مقسّمة/.test(await sara.getByRole("dialog").locator(".orders .row", { hasText: "مزرعة دبين" }).innerText()), "the outing shows it's split once it's calculated");

// ───────── Group gift: one payer, the recipient doesn't contribute ─────────
await sara.getByRole("button", { name: "إضافة عملية" }).click();
await sara.locator(".op-type", { hasText: "هدية جماعية" }).click();
await sara.getByLabel("اسم العملية").fill("عيد ميلاد");
await sara.getByLabel(/المبلغ الكلي/).fill("10.001");
await sara.getByRole("button", { name: "التالي", exact: true }).click();
check(await sara.locator(".pchip[aria-pressed=true]", { hasText: "أنا" }).isVisible(), "I'm the payer by default");
await sara.getByRole("button", { name: "التالي", exact: true }).click();
await sara.locator(".pchip", { hasText: "لينا" }).click();
await sara.getByRole("button", { name: "التالي", exact: true }).click();
check(await sara.getByRole("button", { name: "التالي", exact: true }).isDisabled(), "nobody is selected until I choose");
check((await sara.locator(".pchip", { hasText: "لينا" }).count()) === 0, "the gift's recipient isn't offered as a contributor");
await sara.getByRole("button", { name: "تحديد الكل" }).click();
await shot(sara, "gift-people");
await sara.getByRole("button", { name: "التالي", exact: true }).click();
check(await sara.getByText(/فرق التقريب: فلس واحد/).isVisible(), "shows the 1 fils rounding difference");
await sara.getByRole("button", { name: /تحديد مبلغ لكل شخص/ }).click();
await sara.getByLabel("حصة أحمد").fill("4");
check(await sara.locator(".warn", { hasText: "بقي" }).isVisible(), "custom amounts must add up to the total");
await sara.getByLabel("حصة أنا").fill("6.001");
await sara.getByRole("button", { name: "مراجعة العملية" }).click();
check(/لك 4 د\.أ/.test(await sara.locator(".my-outing").innerText()), "review shows how my balance changes");
check(await sara.getByText(/الهدية إلى: لينا/).isVisible(), "review names the recipient");
await shot(sara, "gift-review");
await sara.getByRole("button", { name: "حفظ العملية" }).click();
await sara.getByText("تم تسجيل العملية بنجاح").first().waitFor();
check((await sara.locator(".share-row").count()) === 1, "only Ahmad owes for the gift");
check((await sara.locator(".share-row a").first().getAttribute("href")).includes(encodeURIComponent("هدية إلى لينا")), "the message says it's a gift for Lina");
await sara.getByRole("button", { name: "عرض ملخص الحساب" }).click();
await sara.getByRole("navigation").waitFor();
await tab(sara, /مجموعاتي/);
await sara.locator(".gtile", { hasText: "الشلة" }).click();
await sara.getByRole("button", { name: "إغلاق" }).click();
await tab(sara, /ملخص الحساب/);
await shot(sara, "home-after-split");
// Quick "+": pick the person, then a small amount form, no "which kind?" step first
await sara.locator(".fab").click();
check(!(await sara.locator(".qd").count()), "the debt type is not asked before the person");
await sara.getByRole("dialog").getByText("أحمد").first().click();
check(await sara.getByLabel("المبلغ (د.أ)").isVisible(), "picking the person opens the amount form straight away");
check(await sara.getByLabel("المبلغ (د.أ)").evaluate((el) => el === document.activeElement), "with the cursor in the amount");
check(await side(sara, true).getAttribute("aria-pressed") === "true", "with «لي» preset");
check(!(await sara.locator(".entries").count()), "and only the small form, not the whole friend page");
await sara.getByRole("button", { name: "إغلاق" }).click();
check(await sara.locator(".open-items").isVisible(), "the summary lists debts not paid yet");
check(await sara.locator(".hero .net-note").isVisible(), "the summary says its totals are net per person");
{
  const row = sara.locator(".open-items .oi-row").first();
  await row.getByRole("button", { name: /لم يُدفع/ }).click();
  await row.locator(".pay-toggle.paid").waitFor();
  check(await row.locator(".pay-toggle.paid").isVisible(), "on the summary too, one tap marks a debt paid");
}
check((await sara.getByRole("button", { name: /تذكير/ }).count()) === 0, "no reminder button on the summary tab");
await tab(sara, /جهات الاتصال/);
await sara.getByRole("button", { name: "تذكير المدينين" }).click();
check(await sara.getByRole("dialog").getByText("أحمد").first().isVisible(), "reminders live on the contacts tab");
await shot(sara, "remind");
await sara.getByRole("button", { name: "إغلاق" }).click();
await shot(sara, "contacts-tab");
// A friend with a name only (no phone number)
await sara.getByRole("button", { name: "إضافة صديق" }).click();
await sara.getByLabel("الاسم", { exact: true }).fill("خالد");
await sara.getByRole("button", { name: "حفظ", exact: true }).click();
await sara.locator(".frow", { hasText: "خالد" }).waitFor();
check(await sara.locator(".frow", { hasText: "خالد" }).getByText("بدون رقم").isVisible(), "a friend can be added with a name only");
await sara.locator(".frow", { hasText: "خالد" }).locator(".frow-hit").click({ force: true });
await sara.getByLabel("المبلغ (د.أ)").fill("3");
await sara.getByLabel("على شو؟").fill("قهوة");
await sara.getByRole("button", { name: "تسجيل", exact: true }).click();
await sara.locator(".entry", { hasText: "قهوة" }).waitFor();
check((await sara.getByRole("button", { name: "حسنًا" }).count()) === 0, "no message offer for a name-only friend");
check((await text(sara, ".big-bal .amt")).includes("3"), "debts work with a name-only friend");
// Later, give him a number: his open debts move to it
await sara.getByRole("button", { name: /إضافة رقم/ }).click();
await sara.getByLabel("رقم الهاتف").last().fill("0796666666");
await sara.getByRole("button", { name: "إضافة الرقم ونقل الديون" }).click();
await sara.getByText("079 666 6666").first().waitFor();
check((await text(sara, ".big-bal .amt")).includes("3"), "the debt moved to his number");
check(await sara.locator(".entry", { hasText: "قهوة" }).first().isVisible(), "with the same note");
await sara.getByRole("button", { name: "إغلاق" }).click();
check((await sara.locator(".frow", { hasText: "خالد" }).count()) === 1, "he shows once, under his number");
// Delete a group
await tab(sara, /مجموعاتي/);
await sara.locator(".gtile.new").click();
await sara.getByLabel("اسم المجموعة").fill("تجربة");
await sara.getByRole("button", { name: "إنشاء المجموعة" }).click();
await sara.getByRole("button", { name: "+ إضافة", exact: true }).click();
await sara.getByLabel("الاسم", { exact: true }).fill("سلمى");
await sara.getByLabel("رقم الهاتف", { exact: true }).fill("0790000009");
await sara.getByRole("button", { name: "حفظ", exact: true }).click();
await sara.getByRole("dialog").locator(".row-wrap", { hasText: "سلمى" }).waitFor();
await sara.getByRole("button", { name: "حذف: سلمى" }).click();
check(await sara.locator(".del-ask").isVisible(), "the trash icon turns into a delete confirmation");
await shot(sara, "delete-confirm");
await sara.getByRole("button", { name: "تأكيد الحذف؟ سلمى" }).click();
await sara.waitForTimeout(400);
check((await sara.getByRole("dialog").locator(".row-wrap", { hasText: "سلمى" }).count()) === 0, "the creator can take a member out");
await sara.getByRole("button", { name: /حذف المجموعة/ }).click();
await sara.getByRole("button", { name: "نعم، احذف" }).click();
await sara.waitForTimeout(500);
check((await sara.locator(".gtile", { hasText: "تجربة" }).count()) === 0, "the creator can delete a group");
await tab(sara, /جهات الاتصال/);
check(await sara.locator(".frow", { hasText: "سلمى" }).getByRole("button", { name: "حذف: سلمى" }).isVisible(), "a contact with no entries can be deleted");
await sara.locator(".frow", { hasText: "سلمى" }).getByRole("button", { name: "حذف: سلمى" }).click();
await sara.getByRole("button", { name: "تأكيد الحذف؟ سلمى" }).click();
await sara.waitForTimeout(400);
check((await sara.locator(".frow", { hasText: "سلمى" }).count()) === 0, "and is gone after confirming");
check((await sara.locator(".frow", { hasText: "أحمد" }).getByRole("button", { name: /^حذف:/ }).count()) === 0, "no delete for someone with entries");
await tab(sara, /ملخص الحساب/);
await noHorizontalScroll(sara, "home");

// ───────── Ahmad, in a second tab ─────────
const ahmad = await ctx.newPage();
watchErrors(ahmad, "ahmad");
await ahmad.goto(URL);
await ahmad.locator(".wrap").waitFor();
await ahmad.getByRole("button", { name: "الإعدادات" }).click();
await ahmad.getByRole("button", { name: "تسجيل الخروج" }).click();
await signIn(ahmad, "+962 78 222 2222", "أحمد");
await shot(ahmad, "ahmad-home");
await tab(ahmad, /مجموعاتي/);
check((await ahmad.locator(".gtile", { hasText: "الشلة" }).count()) === 1, "Ahmad sees the group he was added to");
await tab(ahmad, /ملخص الحساب/);
await ahmad.locator(".acc.out .acc-more").click();
await shot(ahmad, "ahmad-accounts");
const saraForAhmad = await text(ahmad, ".acc.out .row:has-text('سارة')").catch(() => "");
check(saraForAhmad.length > 0, "Ahmad sees Sara under 'I owe'", `Ahmad sees: ${saraForAhmad}`);
check((await ahmad.locator(".acc .row .who b", { hasText: /^لينا$/ }).count()) === 0, "Ahmad sees Lina from the group, but not her entries with Sara");

await ahmad.locator(".acc.out .row:has-text('سارة')").click();
await shot(ahmad, "ahmad-friend");
check(!(await ahmad.getByLabel("المبلغ (د.أ)").isVisible()), "with entries, the form is tucked away and the lists come first");
check(await ahmad.locator(".entry.by-other .by-badge").first().isVisible(), "entries Sara added show a lock badge on Ahmad's side");
check((await ahmad.locator(".entry.by-other").first().getByRole("button", { name: /خيارات أخرى/ }).count()) === 0, "and he can't strike them");
check(await ahmad.getByRole("button", { name: /دين جديد/ }).isVisible(), "'دين جديد' opens the form");
await ahmad.getByRole("button", { name: "كشف حساب", exact: true }).click();
check(await ahmad.getByRole("link", { name: /رسالة واتساب/ }).isVisible(), "the statement can go as a WhatsApp message or a PDF");
const [popup] = await Promise.all([ahmad.waitForEvent("popup"), ahmad.getByRole("button", { name: /كشف حساب PDF/ }).click()]);
await popup.waitForLoadState();
check((await popup.title()).includes("كشف حساب"), "the PDF statement opens ready to print");
await popup.close();
await ahmad.getByRole("button", { name: "تعليق واحد", exact: true }).first().click();
check(await ahmad.locator(".bubble", { hasText: "رجّعهم الخميس" }).isVisible(), "the other side sees the comment");
await ahmad.getByRole("textbox", { name: /اكتب تعليق/ }).fill("أكيد");
await ahmad.getByRole("button", { name: "إرسال", exact: true }).click();
await ahmad.locator(".bubble.mine", { hasText: "أكيد" }).waitFor();
await ahmad.getByRole("button", { name: "تسوية", exact: true }).click();
await ahmad.getByRole("button", { name: "نعم، سوِّ الحساب" }).click();
await ahmad.locator(".big-bal .amt.zero").waitFor();
await shot(ahmad, "ahmad-settled");

await sara.bringToFront();
const notified = await sara.locator(".toast.push").first().waitFor({ timeout: 4000 }).then(() => true, () => false);
check(notified, "Sara gets a notification when Ahmad settles");
await shot(sara, "sara-notified");
await tab(sara, /ملخص الحساب/);
check((await sara.locator(".acc .row:has-text('أحمد')").count()) === 0, "once settled, Ahmad leaves Sara's owed lists");

// ───────── Reverse an entry ─────────
await sara.locator(".acc .row:has-text('لينا')").first().click();
const before = await text(sara, ".big-bal");
check((await sara.locator(".entry-actions").getByRole("button", { name: "إلغاء" }).count()) === 0, "no one-tap cancel next to 'not paid'");
await sara.getByRole("button", { name: /خيارات أخرى/ }).first().click();
await sara.getByRole("menuitem", { name: "شطب الدين" }).click();
check(await sara.locator(".entry .confirm").getByText(/لينا/).isVisible(), "the strike confirmation names the person");
await sara.getByRole("button", { name: "نعم، اشطبه" }).click();
await sara.waitForTimeout(400);
check((await sara.locator(".entry.void").count()) === 1, "a reversed entry stays in history, struck through");
await shot(sara, "sara-lina-reversal");
check((await text(sara, ".big-bal")) !== before, "balance updates after the reversal");
await sara.getByRole("button", { name: "إغلاق" }).click();

// ───────── Dark mode and a small screen ─────────
await sara.emulateMedia({ colorScheme: "dark" });
await shot(sara, "dark-home");
await sara.locator(".row").first().click();
await shot(sara, "dark-friend");
await sara.getByRole("button", { name: "إغلاق" }).click();
await tab(sara, /مجموعاتي/);
await sara.locator(".gtile", { hasText: "الشلة" }).click();
await shot(sara, "dark-group");

await sara.setViewportSize({ width: 320, height: 640 });
await sara.getByRole("button", { name: "إغلاق" }).click();
await sara.emulateMedia({ colorScheme: "light" });
await shot(sara, "small-home");
await noHorizontalScroll(sara, "320px screen");

// ───────── Join a group from the invite link ─────────
const rana = await ctx.newPage();
watchErrors(rana, "rana");
await rana.goto(URL);
await rana.getByRole("button", { name: "الإعدادات" }).click();
await rana.getByRole("button", { name: "تسجيل الخروج" }).click();
await rana.goto(inviteUrl);
check(await rana.getByText("تمت دعوتك إلى مجموعة").isVisible(), "invite link mentions the group on the sign-in screen");
await signIn(rana, "0795555555", "رنا");
await rana.getByRole("dialog").getByRole("heading", { name: "الشلة" }).waitFor();
await shot(rana, "join");
await rana.getByRole("button", { name: "طلب الانضمام" }).click();
await rana.getByText("بانتظار موافقة سارة").waitFor();
await shot(rana, "join-sent");
await rana.getByRole("button", { name: "حسنًا" }).click();
await tab(rana, /مجموعاتي/);
check(await rana.locator(".gtile.waiting", { hasText: "الشلة" }).isVisible(), "Rana's request waits for the admin");
check((await rana.locator("button.gtile", { hasText: "الشلة" }).count()) === 0, "the link alone doesn't let Rana in");
await shot(rana, "join-waiting");

// Sara (the creator) approves; Ahmad, a plain member, isn't asked
await sara.bringToFront();
await sara.reload();
await tab(sara, /مجموعاتي/);
await sara.locator("button.gtile", { hasText: "طلب انضمام واحد" }).click();
await shot(sara, "join-request");
await sara.getByRole("button", { name: "الموافقة على رنا" }).click();
await sara.getByRole("dialog").locator("button.row", { hasText: "رنا" }).waitFor();
check((await sara.getByRole("button", { name: "الموافقة على رنا" }).count()) === 0, "the request is gone once approved");

await rana.bringToFront();
await rana.locator("button.gtile", { hasText: "الشلة" }).click();
await rana.getByRole("dialog").locator(".row", { hasText: "أحمد" }).waitFor();
check((await rana.getByRole("dialog").locator(".row").count()) === 4, "after approval, Rana sees all 4 members");
await shot(rana, "joined");

check(errors.length === 0, "no console errors", `console errors:\n${errors.join("\n")}`);
await browser.close();
