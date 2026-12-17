import { describe, expect, it } from "vitest";
import { buildFriends } from "./friends";
import { makeTxn, manualTxn, paymentFor } from "./ledger";
import { fromFriendLine, reminderFor, waOutingMessage, waReminder, waStatement, waTxnMessage } from "./messages";

const ME = "+962791111111", AMAL = "+962782222222";
const URL_LINE = "📒 دفترنا: https://daftarna-99fad.web.app";

describe("reminder (SPEC: رسائل الأصدقاء)", () => {
  it("names the amount, the reason and CliQ, kindly", () => {
    expect(waReminder("أمل", 5000, { cliq: "ESRAA22", reason: "عشاء الخميس" })).toBe(
      `مرحبا أمل 🌷\nبس للتذكير: باقي عليك 5 د.أ من «عشاء الخميس».\nعلى راحتك 🙏\nCliQ: ESRAA22\n\n${URL_LINE}`);
  });

  it("drops the reason and CliQ lines when there are none", () => {
    expect(waReminder("أمل", 2500)).toBe(`مرحبا أمل 🌷\nبس للتذكير: باقي عليك 2.500 د.أ.\nعلى راحتك 🙏\n\n${URL_LINE}`);
  });

  it("uses the newest debt that's still open as the reason", () => {
    const txns = [
      makeTxn(manualTxn("iLentHim", ME, AMAL, 3000, "تكسي", "إسراء"), "1", 1),
      makeTxn(manualTxn("iLentHim", ME, AMAL, 5000, "عشاء الخميس", "إسراء"), "2", 2),
      // Something I owe Amal is newer, but it's not what she owes me
      makeTxn(manualTxn("iLentHim", AMAL, ME, 1000, "قهوة", "أمل"), "3", 3),
    ];
    const [amal] = buildFriends(ME, [], txns);
    expect(reminderFor(amal, ME, "إسراء", "", true)).toContain("من «عشاء الخميس»");

    // Once dinner is paid, the reason falls back to the taxi
    const paid = makeTxn(paymentFor(txns[1], 5000, ME, "إسراء"), "4", 4);
    const [after] = buildFriends(ME, [], [...txns, paid]);
    expect(reminderFor(after, ME, "إسراء", "", true)).toContain("من «تكسي»");
  });

  it("tells a friend who may not have the app who sent it and how to stop it", () => {
    const [amal] = buildFriends(ME, [], [makeTxn(manualTxn("iLentHim", ME, AMAL, 5000, "", "إسراء"), "1", 1)]);
    expect(reminderFor(amal, ME, "إسراء", "", null)).toContain(fromFriendLine("إسراء"));
    expect(reminderFor(amal, ME, "إسراء", "", false)).toContain(fromFriendLine("إسراء"));
    expect(reminderFor(amal, ME, "إسراء", "", true)).not.toContain("ℹ️");
  });
});

describe("balance line", () => {
  const lend = (amount: number, mine = true) =>
    makeTxn(mine ? manualTxn("iLentHim", ME, AMAL, amount, "", "إسراء") : manualTxn("iLentHim", AMAL, ME, amount, "", "أمل"), "x", 1);

  it("speaks from the friend's side in plain Jordanian", () => {
    expect(waTxnMessage(lend(2000), ME, "أمل", 2000)).toContain("👈 المجموع اللي عليك: 2 د.أ");
    expect(waTxnMessage(lend(2000, false), ME, "أمل", -2000)).toContain("👈 إلك عندي: 2 د.أ");
    expect(waTxnMessage(lend(2000), ME, "أمل", 0)).toContain("\nخالصين ✓");
  });
});

describe("statement", () => {
  it("writes عليك or إلك on every line, no + or − signs", () => {
    const txns = [
      makeTxn(manualTxn("iLentHim", ME, AMAL, 4000, "غدا", "إسراء"), "1", 1),
      makeTxn(manualTxn("iLentHim", AMAL, ME, 1500, "قهوة", "أمل"), "2", 2),
    ];
    const st = waStatement(txns, ME, "أمل", "إسراء");
    expect(st).toContain(": عليك 4 د.أ، غدا");
    expect(st).toContain(": إلك 1.500 د.أ، قهوة");
    expect(st).not.toMatch(/[+−]\d/);
    expect(st).toContain("👈 المجموع اللي عليك: 2.500 د.أ");
  });

  it("says so when there's nothing yet", () => {
    expect(waStatement([], ME, "أمل", "إسراء")).toContain("ما في ديون مسجّلة");
  });
});

describe("message to a friend without the app", () => {
  const t = makeTxn(manualTxn("iLentHim", ME, AMAL, 2500, "تكسي", "إسراء"), "1", 1);

  it("adds who sent it through Daftarna, and how to stop it, above the link", () => {
    const msg = waTxnMessage(t, ME, "أمل", 2500, "jo", { fromName: "إسراء" });
    expect(msg.endsWith(`${fromFriendLine("إسراء")}\n\n${URL_LINE}`)).toBe(true);
    expect(fromFriendLine("إسراء")).toContain("من إسراء عبر دفترنا");
    expect(fromFriendLine("إسراء")).toContain("احكي لـإسراء وبتوقف");
  });

  it("leaves it out for friends who have the app", () => {
    expect(waTxnMessage(t, ME, "أمل", 2500)).not.toContain("ℹ️");
  });

  it("still says who it's from when my name is empty", () => {
    expect(fromFriendLine("  ")).toContain("من صديقك عبر دفترنا");
  });
});

describe("outing", () => {
  it("says خالصين when even", () => {
    expect(waOutingMessage("أمل", "رحلة", 9000, 3000, 3000, 0)).toContain("خالصين ✓");
  });
});
