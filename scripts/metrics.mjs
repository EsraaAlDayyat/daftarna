// Weekly success metrics (SPEC.md, "ماذا نقيس"), read straight from Firestore and Firebase Auth.
// Read-only, and it prints counts only: no names or phone numbers.
//
//   GOOGLE_APPLICATION_CREDENTIALS=path/to/service-account.json npm run metrics
//   npm run metrics -- --weeks 12 --json
//
// The service account needs read access to Firestore and Auth (for example the "Firebase Viewer" role).
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { weeklyMetrics } from "@daftarna/core/metrics";

const args = process.argv.slice(2);
const weeksArg = args.indexOf("--weeks");
const weeks = weeksArg >= 0 ? Number(args[weeksArg + 1]) : 8;
if (!Number.isInteger(weeks) || weeks < 1) throw new Error("--weeks needs a whole number");
const asJson = args.includes("--json");

initializeApp({ credential: applicationDefault(), projectId: process.env.FIREBASE_PROJECT_ID ?? "daftarna-99fad" });

const snap = await getFirestore().collection("txns").get();
const txns = snap.docs.map((d) => {
  const x = d.data();
  return { ...x, id: d.id, createdAt: x.createdAt instanceof Timestamp ? x.createdAt.toMillis() : 0 };
});

const members = [];
let pageToken;
do {
  const page = await getAuth().listUsers(1000, pageToken);
  for (const u of page.users) {
    if (u.phoneNumber) members.push({ phone: u.phoneNumber, joinedAt: Date.parse(u.metadata.creationTime) });
  }
  pageToken = page.pageToken;
} while (pageToken);

const report = weeklyMetrics(txns, members, Date.now(), weeks);

if (asJson) {
  console.log(JSON.stringify(report.map((w) => ({ ...w, week: new Date(w.week).toISOString() })), null, 2));
} else {
  const day = (t) => new Date(t + 3 * 3600_000).toISOString().slice(0, 10); // Amman date
  const rate = (r) => (r === null ? "—" : r.of === 0 ? "0/0" : `${r.count}/${r.of} (${Math.round((100 * r.count) / r.of)}%)`);
  console.log(`Daftarna metrics: ${txns.length} entries, ${members.length} accounts\n`);
  console.table(report.map((w) => ({
    "Week of (Sun)": day(w.week),
    "North Star: paid ≤30d": w.settled30,
    "Adoption: debt ≤24h": rate(w.adoption),
    "Growth: reached first": rate(w.growth),
    "Retention: week 2": rate(w.retention),
  })));
  console.log("Rates are out of the accounts created that week. Retention shows — until that cohort's second week is over.");
}
