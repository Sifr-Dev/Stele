# Stele

توثيق يُفشل البناء عندما يتوقف عن مطابقة منتجك. يحوّل Stele مجلدًا من ملفات
Markdown إلى موقع ثابت، ثم يرفض اعتباره سليمًا حتى تتفق الروابط والمراسي
والعناوين والبيانات الأمامية وكتل الشيفرة وملف العقد ومسارات OpenAPI.

[![CI](https://github.com/Sifr-Dev/Stele/actions/workflows/ci.yml/badge.svg)](https://github.com/Sifr-Dev/Stele/actions/workflows/ci.yml)
[![Bun](https://img.shields.io/badge/Bun-1.1%2B-black)](https://bun.sh)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**العربية** | [English](README.md)

يتطلب Bun بإصدار 1.1 أو أحدث، وبلا اعتماديات وقت التشغيل: محلّل Markdown
والمُلوّن وخادم المعاينة كلها شيفرة محلية داخل المستودع.

الاسم مأخوذ من اللوح الحجري الذي كان يُنقش عليه العقد، والأداة تعامل التوثيق
بالمنطق ذاته: يُقارَن النثر بعقد قابل للقراءة آليًا في كل تشغيل.

## التثبيت

من المصدر:

```bash
git clone https://github.com/Sifr-Dev/Stele.git
cd Stele
bun install
```

بعد `bun install` لا يلزم أي إعداد إضافي: لا يوجد ملف تهيئة ولا نظام إضافات.
يعمل `Stele` من الشيفرة المصدرية مباشرة، إما عبر السكربت `bun run stele` أو
عبر `bun src/cli.ts`. اعتمادات التطوير هي `typescript` و`@types/bun` فقط.

## ما يفعله

- **يبني موقعًا.** يتحوّل Markdown مع بيانات أمامية مُتحقَّق منها إلى HTML فيه تنقّل،
  وفهرس محتويات لكل صفحة، وفهرس بحث على جانب العميل، وورقة أنماط. وتُنسخ الملفات
  غير Markdown كما هي.
- **يفحص قبل أن يكتب.** يشغّل `build` و`serve` الفحوص نفسها التي يشغّلها `check`؛
  وفشل فحص يعني عدم كتابة أي مخرج.
- **يفشل عند خلل البنية.** أهداف الروابط المفقودة، والمراسي الغائبة، ومعرّفات
  العناوين المكرّرة، والصفحات غير القابلة للوصول، والبيانات الأمامية غير الصالحة،
  ولغات الشيفرة المجهولة أو الناقصة، ومخالفات العقد، كلها تُنتج ملفًا وسطرًا ورمزًا
  ثابتًا وتلميحًا.
- **يتحقّق من عقد.** يمكن لـ `stele.contract.json` أن يشترط صفحات وعناوين وأوامر
  ومحتويات كتل شيفرة وتغطية مسارات OpenAPI.
- **حتمي.** بناءان لمدخل لم يتغيّر متطابقان بايتًا ببايت، بما في ذلك فهرس البحث
  وترتيب الملفات. ويثبت `bun run check:determinism` ذلك ببناء مرتين ومقارنة كل
  بايت.

## البدء السريع

```bash
bun run stele -- check --src fixtures/docs --contract fixtures/docs/stele.contract.json
bun run stele -- build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist
bun run stele -- serve --src fixtures/docs --out .stele/preview
```

الأمر الأول يفحص مجموعة `Lumen` التجريبية المكوّنة من ثماني صفحات، والثاني يكتب
الموقع الثابت، والثالث يعرضه على `http://127.0.0.1:4173/`.

المخرجات على المجموعة التجريبية:

```console
$ bun run stele -- check --src fixtures/docs --contract fixtures/docs/stele.contract.json
stele check: ok — 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings

$ bun run stele -- build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist
stele build: 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings
stele build: wrote 12 files (75.3 KiB) to dist
```

اثني عشر ملفًا يكتبه البناء: ثماني صفحات HTML، و`_stele/style.css`،
و`_stele/search.js`، و`_stele/search-index.json`، ونسخة من
`assets/sample-events.jsonl`. أما الملف الثالث عشر، `.stele-manifest.json`،
فيسجّل ما ولّدته الأداة، حتى تُحذف الصفحات القديمة دون المساس بأي ملف لم تكتبه.

## أمثلة استخدام

فحص توثيق هذا المستودع نفسه، وهو المجموعة التي تُفحص في CI:

```bash
bun run check
bun run build
bun run typecheck
bun test
```

يفحص `bun run check` توثيق هذا المستودع نفسه وهو ما تشغّله CI، ويبني `bun run
build` مجلد `dist/`، ويشغّل `bun run typecheck` الأمر `tsc --noEmit`، أما
`bun test` فينفّذ 125 اختبارًا و301 تحقّقًا في 9 ملفات.

فحص صارم مع كشف الأخطاء آليًا:

```bash
bun run stele -- check --src docs --contract stele.contract.json --strict --json
```

الفشل المتوقع من مجموعة `fixtures/broken` يوضّح شكل التشخيصات:

```console
$ bun src/cli.ts check --src fixtures/broken --no-contract
fixtures/broken/guide/setup.md:15 error[duplicate-heading] heading "Duplicate" produces duplicate id "duplicate" (first used on line 11)
  hint: rename the heading or give it an explicit id with {#custom-id}
...
stele check: failed — 3 pages, 3 links, 6 errors, 0 warnings
```

## ما الذي يفحصه `check`

| المجال | يفشل عندما | مثال الرمز |
| --- | --- | --- |
| الروابط الداخلية | هدف مفقود أو رابط يصعد فوق جذر التوثيق | `broken-link` |
| المراسي | `#fragment` لا يطابق معرّف عنوان في الصفحة الهدف | `missing-anchor` |
| معرّفات العناوين | عنوانان في صفحة واحدة يولّدان المعرّف نفسه | `duplicate-heading` |
| رسم الروابط | صفحة لا يمكن الوصول إليها من `index.md`، أو غياب `index.md` | `orphan-page`, `missing-index` |
| frontmatter | حقل مطلوب ناقص، أو حقل غير معروف، أو YAML خارج المجموعة المدعومة | `frontmatter-missing`, `frontmatter-invalid`, `frontmatter-parse` |
| أسماء الملفات | صفحة ليست `.md` بأحرف صغيرة ودون kebab-case | `filename-policy` |
| سياجات الشيفرة | سياج بلا لغة، أو لغة غير معروفة، أو بيانات وصفية تالفة، أو سياج غير مغلق | `code-language-missing`, `code-language-unknown`, `code-meta-invalid`, `code-fence-unclosed` |
| العقد | صفحة أو عنوان أو أمر أو مقتطف مطلوب غائب | `contract-page-missing`, `contract-heading-missing`, `contract-command-missing`, `contract-code-block-*` |
| OpenAPI | مسار موثّق غير موجود في المواصفة، أو مسار في المواصفة غير موثّق | `openapi-route-unknown`, `openapi-route-undocumented` |
| الروابط الخارجية | اختياريًا مع `--external`: رابط بعيد فشل أو أعاد `4xx`/`5xx` | `external-link-failed` |

التحذيرات، مثل تخطّي مستوى عنوان أو رابط خارجي غير مؤكَّد أو مفتاح عقد غير معروف،
لا تُفشل التشغيل إلا مع `--strict`. التشخيصات مرتّبة حسب الملف ثم
السطر ثم الرمز، فتبقى المخرجات مستقرة بين التشغيلات.

## ملف العقد

ملف `stele.contract.json` هو العقد الذي يفحصه `check`:

```json
{
  "version": 1,
  "requiredPages": ["index.md", "guide/install.md"],
  "requiredHeadings": [
    { "page": "guide/install.md", "heading": "Verify the installation", "depth": 2 }
  ],
  "requiredCommands": [
    { "command": "lumen --version", "page": "guide/install.md" }
  ],
  "codeBlocks": [
    {
      "page": "guide/install.md",
      "language": "bash",
      "contains": ["curl -fsSL"],
      "minCount": 1
    }
  ],
  "openapi": {
    "file": "../openapi.json",
    "requireDocumentedRoutes": true,
    "requireRoutesInSpec": true
  }
}
```

تُطابَق الأوامر داخل كتل `bash` و`sh` و`zsh` و`console` بعد إزالة الموجّهات
`$ `، وتُوثَّق مسارات OpenAPI في كتل `http` يبدأ أول سطر فيها بـ `METHOD /path`.

## الإعدادات ومرجع CLI

لا يوجد ملف إعداد: كل الضبط عبر الرايات والوسائط.

| الأمر | الغرض |
| --- | --- |
| `stele check` | تشغيل الفحوص دون كتابة أي ملف |
| `stele build` | تشغيل الفحوص ثم كتابة الموقع |
| `stele serve` | فحص وبناء ثم معاينة محلية |
| `stele version` | طباعة الإصدار |

| الخيار | الأوامر | الافتراضي | الأثر |
| --- | --- | --- | --- |
| `--src` | الكل | `docs` | مجلد التوثيق |
| `--out` | build, serve | `dist` / `.stele/preview` | مجلد الإخراج |
| `--contract` | الكل | `stele.contract.json` إن وُجد | ملف العقد |
| `--title` | build, serve | عنوان `index.md` | عنوان الموقع |
| `--no-contract` | الكل | معطّل | تخطّي العقد وOpenAPI |
| `--no-check` | build, serve | معطّل | تخطّي الفحوص، للتصحيح فقط |
| `--exclude-drafts` | الكل | معطّل | استبعاد `draft: true` |
| `--external` | check, build, serve | معطّل | فحص الروابط البعيدة |
| `--strict` | check, build, serve | معطّل | التحذيرات تصبح أخطاء |
| `--json` | check, build | معطّل | مخرجات قابلة للقراءة آليًا |
| `--quiet` | check, build | معطّل | الأخطاء فقط |
| `--port` | serve | `4173` | المنفذ، و`0` لمنفذ حر |
| `--host` | serve | `127.0.0.1` | عنوان الاستماع |

رموز الخروج: `0` نجاح، و`1` خطأ واحد أو أكثر (أو تحذير مع `--strict`)، و`2`
خطأ استخدام أو إعداد، بما فيه مجلد توثيق مفقود أو عقد غير قابل للقراءة.

يُغطّى المرجع الكامل للرايات وfrontmatter وصيغة العقد بالتفصيل في
[مرجع CLI العربي](docs/ar/reference/cli.md) و[دليل العقود](docs/ar/guide/contracts.md).

## البنية والتطبيق

خط الأنابيب ثلاث مراحل: `cli.ts` يحلّل الوسائط، ثم `project.ts` يحمّل الصفحات،
ثم `checks.ts` ينتج التشخيصات، وأخيرًا `build.ts` يكتب المخرجات. ولا يُكتب أي
ملف قبل نجاح الفحص.

```text
src/
  cli.ts          تحليل الوسائط وتوزيع الأوامر والطباعة
  project.ts      المشي على المجلد، frontmatter، نموذج الصفحة
  markdown.ts     محلّل Markdown واستخراج الروابط
  frontmatter.ts  محلّل مجموعة YAML الفرعية والمخطط
  graph.ts        حلّ الروابط والمراسي والأصول
  checks.ts       فحوص الروابط والمراسي واليتيمة والعقد والخارجية
  contract.ts     تحميل العقد والتحقّق منه
  openapi.ts      قراءة OpenAPI وفحص المسارات
  render.ts       قوالب HTML والتنقل وفهرس الصفحة
  build.ts        الإخراج الحتمي وملف manifest
  serve.ts        خادم المعاينة
  assets.ts       التنسيقات وسكربت البحث المضمّنان
  diag.ts         نموذج التشخيص وتنسيقه
  paths.ts        مسارات نسبية آمنة داخل جذر التوثيق
  slug.ts         قواعد تحويل العناوين إلى معرّفات
  highlight.ts    تلوين الشيفرة بلغات محدّدة
docs/             توثيق المشروع نفسه، يفحصه هو
docs/ar/          النسخة العربية من صفحات الوثائق
fixtures/docs/    مجموعة Lumen، بثماني صفحات مع عقد ومواصفة OpenAPI
fixtures/broken/  مجموعة تفشل عمدًا في ستة فحوص بنيوية
tests/            اختبارات المحلّل والرسم والمراسي والعقد والحتمية وCLI
scripts/          إثبات حتمية البناء ببناءين متتاليين
assets/           صور README
```

تفاصيل تنفيذية مهمة:

- **البناء حتمي.** بناءان لمدخلات لم تتغيّر متطابقان بايتًا ببايت، بما في ذلك
  `_stele/search-index.json` وترتيب الملفات. والسكربت
  `bun run check:determinism` يبني مرتين ويقارن كل بايت، ويؤكّد تطابق 13 ملفًا.
- **الإخراج آمن.** يقرأ `build.ts` ملف `.stele-manifest.json` السابق ويحذف منه
  فقط الملفات التي ولّدها سابقًا ولم يعد يولّدها، فلا يمس ملفاتك اليدوية.
- **الفشل صريح.** `build` و`serve` ينفّذان فحوص `check` نفسها؛ أي خطأ يعني عدم
  كتابة ناتج، و`--no-check` مخصّص لتصحيح أخطاء المُولّد وحده.
- **بلا تنفيذ للشيفرة.** بيانات مثل `runnable` في سياج ما تُسجَّل فقط، ولا
  يشغّل `Stele` أي أمر من التوثيق.
- **المعاينة محلية فقط.** خادم `serve` بلا وضع مراقبة ولا تخزين مؤقت، وهو
  للمراجعة المحلية لا للاستضافة الإنتاجية.

## استكشاف الأخطاء

| العرض | السبب المرجّح | المعالجة |
| --- | --- | --- |
| `error[broken-link] cannot resolve ...` | مسار خاطئ أو صفحة غير موجودة؛ تذكّر أن الروابط النسبية تُحلّ من مجلد الصفحة | صحّح المسار أو أضف الصفحة، ولا تستخدم `..` للخروج من جذر التوثيق |
| `error[missing-anchor]` | الجزء بعد `#` لا يطابق أي معرّف عنوان في الصفحة الهدف | اقرأ قائمة `known ids` في التلميح، أو أضف معرّفًا صريحًا `{#custom-id}` |
| `error[duplicate-heading]` | عنوانان بالنص نفسه في صفحة واحدة | أعد تسمية أحدهما أو أعطه معرّفًا صريحًا |
| `error[orphan-page]` | الصفحة غير مرتبطة من `index.md` أو من صفحة قابلة للوصول | أضف رابطًا إليها؛ وجودها في قائمة التنقل لا يكفي |
| `error[frontmatter-missing]` | الملف لا يبدأ بكتلة `---` | أضف `title` و`description` و`order` بين سطري `---` |
| `error[frontmatter-invalid] ... unknown field` | حقل غير مدعوم أو خطأ مطبعي مثل `descriptions` | استخدم الحقول الستة المسموحة فقط |
| `error[frontmatter-parse]` | خرائط متداخلة أو مراسٍ YAML أو مسافة بادئة | استخدم قيمًا مسطّحة أو مصفوفة نصوص |
| `error[code-language-missing]` | سياج بلا لغة | أضف اسم اللغة بعد الأقواس الخلفية، مثل `bash` أو `console` |
| `error[code-language-unknown]` | لغة غير مدعومة | استخدم `text`, `bash`, `console`, `json`, `ts`, `js`, `http`, `yaml`, `toml`, `sql`, `diff` |
| `error[contract-heading-missing]` | العقد يطلب عنوانًا غير موجود | أصلح الصفحة أو صحّح العقد؛ التشخيص يشير إلى العقد لأنه شرط |
| `error[openapi-invalid]` | المستند ليس OpenAPI 3.x صالحًا أو تنقصه استجابات | صحّح المواصفة أو اضبط مسار `file` في العقد |
| `stele: contract file not found: ...` مع الخروج `2` | مرّرت `--contract` إلى ملف غير موجود | صحّح المسار أو احذف الراية |
| `stele: docs directory does not exist: ...` مع الخروج `2` | قيمة `--src` خاطئة | شغّل الأمر من جذر المستودع أو مرّر المسار الصحيح |
| `warning[external-link-unverified]` | الرابط أعاد `401` أو `403` أو `429` | تحقّق يدويًا؛ التحذير لا يُفشل التشغيل إلا مع `--strict` |

عند الحاجة إلى تشخيص قابل للقراءة آليًا، استخدم `--json`؛ فهو يعيد
`{ ok, summary, diagnostics }` مع النصوص نفسها ورمز الخروج نفسه.

## الوثائق

النسخة العربية داخل مجلد التوثيق نفسه، وتفحصها الأداة مع بقية الصفحات:

- [نظرة عامة](docs/ar/index.md)
- [ابدأ العمل](docs/ar/guide/getting-started.md)
- [الفحوص](docs/ar/guide/checks.md)
- [العقود](docs/ar/guide/contracts.md)
- [مرجع سطر الأوامر](docs/ar/reference/cli.md)

الوثائق الإنجليزية هي المرجع الأساسي:

- [نظرة عامة](README.md)
- [فهرس الوثائق](docs/index.md)
- [ابدأ العمل](docs/guide/getting-started.md)
- [الفحوص](docs/guide/checks.md)
- [العقود](docs/guide/contracts.md)
- [مرجع سطر الأوامر](docs/reference/cli.md)

## الاختبارات والتحقّق

| الأمر | ما يتحقّق منه |
| --- | --- |
| `bun run typecheck` | `tsc --noEmit` |
| `bun test` | 125 اختبارًا و301 تحقّقًا في 9 ملفات |
| `bun run check` | 10 صفحات و40 رابطًا و26 شرط عقد |
| `bun run check:fixtures` | 8 صفحات و33 رابطًا و33 شرط عقد |
| `bun run build` | كتابة `dist/` |
| `bun run check:determinism` | تطابق 13 ملفًا بايتًا ببايت بين بناءين |

تغطّي الاختبارات تحليل frontmatter وفشل المخطط، ومحلّل Markdown والمُلوّن،
وتوليد المعرّفات والمراسي، وحلّ الروابط، ورسم الروابط والصفحات اليتيمة، وكل
نوع من متطلبات العقد، ومطابقة مسارات OpenAPI في الاتجاهين، وتكرار البناء
الحتمي، ومخرجات JSON، ورموز الخروج، و`--strict`، و`--no-contract`،
و`--exclude-drafts`. وتؤكّد الاختبارات أن `fixtures/broken` ينتج ستة أخطاء
بالضبط. ويشغّل CI الأوامر نفسها على كل دفع وطلب سحب، مع تأكيد فشل المجموعة
المعطوبة، فيُختبر مسار الفشل أيضًا.

## القيود

هذه قيود معلنة لا مخفية:

- **Markdown مجموعة فرعية.** عناوين ATX وsetext، وفقرات، وكتل شيفرة محوَّطة بسياج
  (fenced) وبمسافة بادئة، وقوائم، واقتباسات، وجداول، وخطوط فاصلة، وروابط، وصور، وشيفرة
  داخلية، وتشديد، وشطب، وروابط تلقائية. HTML الخام يُهرَّب ولا يُعرض، ولا
  توجد حواشٍ ولا قوائم تعريف ولا MDX.
- **frontmatter مجموعة فرعية من YAML.** قيم مسطّحة ومصفوفات انسيابية ومصفوفات
  نصوص كتلية فقط؛ الخرائط المتداخلة والمراسٍ والسلاسل متعددة الأسطر مرفوضة.
- **البحث بسيط.** بحث نصي في المتصفح داخل أول 1500 حرف من كل صفحة وفي عناوين
  المستوى الثاني وما بعده، بلا تجذيع ولا ترتيب دلالي.
- **فحص الروابط الخارجية اختياري وسطحي.** طلب `HEAD` مع رجوع إلى `GET` عند
  `405`/`501`، ومهلة 8 ثوانٍ، وستة طلبات متزامنة، دون تحقّق من محتوى الردّ.
- **التحقّق من OpenAPI بنيوي.** يفحص `info` و`paths` والاستجابات ومعاملات
  المسار والتغطية في الاتجاهين، لا المخططات ولا الأمثلة ولا متطلبات الأمان.
- **بلا بناء تزايدي.** كل تشغيل يعيد قراءة الشجرة كلها؛ وملف manifest يحذف
  المخرجات القديمة فقط.
- **جذر توثيق واحد.** لا إصدارات متعددة ولا تعريب للقالب ولا سمات ولا إضافات.
  صفحات `docs/ar/` عربية المحتوى، لكن قالب HTML المولّد يعلن `lang="en"` ولا
  يضبط اتجاه الصفحة؛ يُقرأ النص العربي صحيحًا في المصادر وعلى GitHub، أما
  الموقع المولّد فيحتاج تعديل القالب إن أردت `dir="rtl"`.
- **الأصول تُنسخ كما هي.** بلا تحسين للصور أو بصمات ملفات.

## الترخيص

MIT. راجع [LICENSE](LICENSE).

المؤلف: Mohamed Salahy
`264395179+mohamedsalahi@users.noreply.github.com`
