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
- كل نص في `i18n.ts`، لا نصوص داخل المكوّنات.
- ابدأ بالمنطق المشترك (`src/core`، `i18n.ts`، `messages.ts`) لأنه يخدم الويب وExpo معًا.

## بعد كل تعديل

```bash
npm test
npm run typecheck
npm run lint
```

أضف اختبارًا لكل خطأ تُصلحه. لا تفتح PR والاختبارات فاشلة.

## البنية

- `src/core/`: منطق بلا مكتبات ويب (الديون، التقسيم، الفلس، الهاتف، الرسائل) مع اختبارات Vitest.
- `src/data/`: واجهة `Backend` مع `firebaseBackend` و`demoBackend`.
- `src/ui/`: شاشات React للويب.
- `functions/`: Cloud Functions (الإشعارات، قراءة الفواتير بـ Claude API).
- مخطط Expo: `packages/core` مشترك، والتطبيق في `mobile/`.

## المهارات الموصى بها

```bash
npx skills add expo/skills
npx skills add callstackincubator/agent-skills
```
