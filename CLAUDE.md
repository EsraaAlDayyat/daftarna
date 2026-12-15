# دفترنا: تعليمات Claude Code

تطبيق أردني للديون الصغيرة بين الأصدقاء، وتقسيم الفواتير، والميزانية الشهرية. النسخة الحالية ويب (React + Vite + Firebase)، والهدف تطبيق Expo / React Native.

## اقرأ أولًا

1. `docs/SPEC.md`: الأخطاء والإصلاحات بالترتيب، ومواصفات الميزانية. **ابدأ من هنا.**
2. `docs/MOBILE-PLAN.md`: خطة التحويل إلى Expo على ٦ مراحل.
3. `docs/PRD.md`: المتطلبات F1–F20 والشاشات (`docs/screens/`).
4. `docs/دفترنا-التصميم.pdf`: **التصميم المعتمد بصريًا** (تضيفه إسراء يدويًا). إذا لم يكن موجودًا، اسأل عنه. لا تنسخ أرقامه، فمثال الفاتورة فيه خاطئ (التفاصيل في SPEC).

عند التعارض: SPEC يتقدّم على مهارة `daftarna-brand` (مثلًا: الخط هو خط النظام). الأرقام في الواجهة إنجليزية (85.750)، وهو قرار إسراء.

## قواعد ثابتة

- **لا تدفع إلى `main` أبدًا.** الدفع إلى `main` ينشر الموقع تلقائيًا (`.github/workflows/deploy.yml`). اعمل على فرع، وافتح Pull Request.
- **لا تغيّر `firestore.rules` ولا `functions/` دون سؤال.**
- استخدم مهارة `daftarna-brand` (`.claude/skills/daftarna-brand/`) في كل قرار تصميم أو نص.
- المبالغ أعداد صحيحة بالفلس دائمًا، ومجموع الحصص يساوي الفاتورة تمامًا.
- كل نص في `packages/core/src/i18n.ts`، لا نصوص داخل المكوّنات.
- ابدأ بالمنطق المشترك (`packages/core`: `i18n.ts`، `messages.ts`، والباقي) لأنه يخدم الويب وExpo وCloud Functions معًا.

## بعد كل تعديل

```bash
npm test
npm run typecheck
npm run lint
```

أضف اختبارًا لكل خطأ تُصلحه. لا تفتح PR والاختبارات فاشلة.

## البنية

- `packages/core/` (`@daftarna/core`): منطق ونصوص بلا مكتبات ويب ولا React (الديون، التقسيم، الفلس، الهاتف، الرسائل، `i18n.ts`) مع اختبارات Vitest. الاستيراد: `@daftarna/core/money`. مضبوط على `lib: ES2023` بلا DOM حتى لا يتسلل إليه شيء خاص بالمتصفح.
- `src/ui/i18n.ts`: سياق React للنصوص في الويب فقط، والنصوص نفسها من `@daftarna/core/i18n`.
- `src/data/`: واجهة `Backend` مع `firebaseBackend` و`demoBackend`.
- `src/ui/`: شاشات React للويب.
- `functions/`: Cloud Functions (الإشعارات، قراءة الفواتير بـ Claude API).
- `mobile/`: تطبيق Expo SDK 58 (Expo Router). مشروع npm مستقل (ليس workspace لأن نسخة React تختلف عن الويب)، ويأخذ الحزمة المشتركة عبر `file:../packages/core`. داخله: `npm install` ثم `npx expo start`، و`npm run typecheck`.
  - `mobile/src/data/nativeBackend.ts`: واجهة `Backend` نفسها بمكتبة `@react-native-firebase`، وتكتب المستندات نفسها التي يكتبها `src/data/firebaseBackend.ts`. أي تغيير في شكل البيانات يجب أن يحدث في الملفين معًا.
  - عقد البيانات `Backend` في `packages/core/src/backend.ts`، وقائمة الأصدقاء والمجاميع في `packages/core/src/friends.ts`.
  - لا يعمل في Expo Go: يحتاج نسخة تطوير (`eas build --profile development`). ملف `google-services.json` خارج git، ويُرفع إلى EAS كمتغيّر ملف باسم `GOOGLE_SERVICES_JSON`.

## المهارات الموصى بها

```bash
npx skills add expo/skills
npx skills add callstackincubator/agent-skills
```
