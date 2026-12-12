<p align="center"><img src="assets/brand/product.svg" alt="Stele" width="64" height="64"></p>

# Stele

يحوّل `Stele` مجلدًا من ملفات Markdown إلى موقع توثيق ساكن، ثم يرفض كتابة الموقع
حتى يتّفق التوثيق مع نفسه. تُفحص الروابط الداخلية والمراسي ومعرّفات العناوين
والبيانات الأمامية وسياجات الشيفرة وملف العقد وتغطية مسارات OpenAPI في كل
تشغيل. فشل فحص واحد يعني عدم كتابة أي مخرج.

[![CI](https://github.com/Sifr-Dev/Stele/actions/workflows/ci.yml/badge.svg)](https://github.com/Sifr-Dev/Stele/actions/workflows/ci.yml)
[![Bun](https://img.shields.io/badge/Bun-1.1%2B-black)](https://bun.sh)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[English](README.md) | **العربية**

## لمن هذه الأداة

هذه الأداة لفرق تحتفظ بتوثيق المنتج في المستودع نفسه مع الشيفرة، وتريد من نظام
التكامل المستمر أن يرفض الروابط القديمة والصفحات الناقصة والمسارات غير الموثّقة
وانحراف العقد. هي أداة بناء، وليست منصّة توثيق مستضافة.

## المتطلبات

- Bun بإصدار 1.1 أو أحدث. جرى الاختبار باستخدام Bun 1.4.5.
- Node.js غير مدعوم. أداة سطر الأوامر مكتوبة بلغة TypeScript وينفّذها Bun،
  وخادم المعاينة يستخدم `Bun.serve`.
- لا توجد اعتماديات وقت تشغيل. محلّل Markdown والمُلوّن وخادم المعاينة شيفرة
  محلية داخل المستودع.
- `Stele` غير منشور على npm. ثبّته من المستودع.

## التثبيت من المستودع

```sh
git clone https://github.com/Sifr-Dev/Stele.git
cd Stele
bun install
bun src/cli.ts version
```

الأمر الأخير يطبع:

```console
0.1.0
```

## البدء السريع

يتضمّن المستودع مجموعة تجريبية كاملة من ثماني صفحات، ومعها عقد ومواصفة OpenAPI.
هذه هي الأوامر التي جرى بها التحقّق من هذا الإصدار:

```console
$ bun src/cli.ts check --src fixtures/docs --contract fixtures/docs/stele.contract.json
stele check: ok - 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings

$ bun src/cli.ts build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist
stele build: 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings
stele build: wrote 12 files (75.5 KiB) to dist

$ bun src/cli.ts serve --src fixtures/docs --contract fixtures/docs/stele.contract.json --out .stele/preview
stele serve: http://127.0.0.1:4173/ (8 pages, 12 files from .stele/preview)
stele serve: press Ctrl+C to stop
```

يكتب البناء ثماني صفحات HTML، و`_stele/style.css`، و`_stele/search.js`،
و`_stele/search-index.json`، وينسخ `assets/sample-events.jsonl`. أما الملف
الثالث عشر، `.stele-manifest.json`، فيسجّل مجموعة المخرجات حتى يحذف بناء لاحق
الصفحات القديمة دون المساس بأي ملف لم يكتبه `Stele`.

## ما الذي يفرضه `check`

| المجال | يفشل عندما | رمز التشخيص |
| --- | --- | --- |
| الروابط الداخلية | يكون الهدف مفقودًا أو يصعد فوق جذر التوثيق | `broken-link` |
| المراسي | لا يطابق `#fragment` أي معرّف عنوان نهائي في الصفحة الهدف | `missing-anchor` |
| معرّفات العناوين | يولّد عنوانان في الصفحة نفسها المعرّف ذاته | `duplicate-heading` |
| مستويات العناوين | يزيد عنوان بأكثر من مستوى واحد | `heading-level-jump` |
| رسم الروابط | تتعذّر الوصول إلى صفحة من `index.md`، أو يغيب `index.md` | `orphan-page`, `missing-index` |
| البيانات الأمامية | تغيب الكتلة، أو يفسد حقل، أو يظهر حقل غير معروف، أو تخرج القيمة عن مجموعة YAML المدعومة | `frontmatter-missing`, `frontmatter-invalid`, `frontmatter-parse` |
| أسماء الملفات | لا يكون اسم الصفحة `.md` بأحرف صغيرة من الحروف والأرقام والنقاط والشرطات السفلية والشرطات | `filename-policy` |
| سياجات الشيفرة | يغيب اسم اللغة، أو تكون اللغة غير معروفة، أو تالفة البيانات الوصفية، أو غير مغلق السياج | `code-language-missing`, `code-language-unknown`, `code-meta-invalid`, `code-fence-unclosed` |
| العقد | تغيب صفحة أو عنوان أو أمر أو كتلة أو محتوى كتلة مطلوب | `contract-page-missing`, `contract-heading-missing`, `contract-command-missing`, `contract-code-block-missing`, `contract-code-block-content` |
| OpenAPI | يكون مسار موثّق غائبًا عن المواصفة، أو مسار فيها غير موثّق، أو كتلة `http` تالفة، أو المواصفة غير صالحة بنيويًا | `openapi-route-unknown`, `openapi-route-undocumented`, `http-block-invalid`, `openapi-invalid`, `openapi-missing` |
| الروابط الخارجية | يجد `--external` فشل شبكة أو رد `4xx`/`5xx` صريحًا | `external-link-failed` |

تُرتَّب التشخيصات حسب الملف ثم السطر ثم الرمز، فيبقى الناتج مستقرًا بين
التشغيلات. ويحمل كل تشخيص رمزًا ثابتًا واسم الملف، ورقم السطر عندما يكون للعيب
سطر مصدر.

هذه تحذيرات لا تُفشل التشغيل إلا مع `--strict`:

- `heading-start-depth`: العنوان الأول ليس `h1`.
- `external-link-unverified`: رابط بعيد أعاد `401` أو `403` أو `429`.
- `contract-unknown-key`: العقد يحتوي مفتاحًا علويًا غير معروف.

تخطّي مستوى عنوان خطأ لا تحذير: يفشل البناء ولا يكتب شيئًا.

تدعم البيانات الأمامية ثمانية حقول:

| الحقل | النوع | مطلوب | ملاحظات |
| --- | --- | --- | --- |
| `title` | نص | نعم | من 1 إلى 120 حرفًا |
| `description` | نص | نعم | من 1 إلى 200 حرفًا |
| `order` | عدد صحيح | نعم | من 0 إلى 9999؛ الأصغر أولًا |
| `tags` | مصفوفة نصوص | لا | تُتحقَّق ولا تُعرض ولا تُفهرس |
| `draft` | منطقي | لا | تُبنى افتراضيًا، ويستبعدها `--exclude-drafts` |
| `updated` | `YYYY-MM-DD` | لا | تُعرض في تذييل الصفحة |
| `lang` | نص | لا | لـ `<html lang>`، والافتراضي `en` |
| `dir` | `ltr` أو `rtl` | لا | لـ `<html dir>`، والافتراضي `ltr` |

الحقول غير المعروفة أخطاء. والخرائط المتداخلة والمراسي والأسماء البديلة
والسلاسل الكتلية متعددة الأسطر مرفوضة، لا مُعاد تفسيرها.

## ملف العقد

يحدّد العقد ما يجب أن يحتويه التوثيق، ووجوده اختياري. عند غيابه تبقى فحوص
الروابط والبنية والبيانات الأمامية وسياجات الشيفرة تعمل. وعند وجوده يُفحص كل
شرط.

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

- مدخلات `requiredPages` مسارات نسبية إلى مجلد التوثيق. المسارات المطلقة والتي
  تصعد فوق الجذر مرفوضة. ولا تُحتسب صفحة المسودة إلا عندما تكون جزءًا من البناء.
- تُطابَق `requiredHeadings` دون اعتبار لحالة الأحرف بعد توحيد المسافات. الحقل
  `depth` اختياري، ويجب أن يطابق المستوى تمامًا عند وجوده.
- تُطابَق `requiredCommands` كمقتطفات نصية داخل كتل `bash` و`sh` و`zsh`
  و`shell` و`console`. وتُزال بادئات `$` و`#` و`>` سطرًا سطرًا قبل المطابقة. ولا
  ينفّذ `Stele` أي أمر.
- تُطابَق `codeBlocks` حسب لغة السياج بعد توحيد الأسماء البديلة. ويطابق `title`
  قيمة `title=` في بيانات السياج. والافتراضي لـ `minCount` هو `1`.
- يُحلّ `openapi.file` بالنسبة إلى ملف العقد. ويساوي علَما تغطية المسارات `true`
  افتراضيًا. تُوثَّق المسارات في كتل `http` يكون أول سطر غير فارغ وغير تعليق فيها
  بالشكل `METHOD /path`. تُتجاهل سلاسل الاستعلام والشرطة المائلة الأخيرة، ويجب أن
  تتطابق قوالب المسار تمامًا.

تُنسب الصفحات والعناوين والأوامر الغائبة إلى ملف العقد. أما كتل الشيفرة الغائبة
أو الناقصة فتُنسب إلى الصفحة التي يجب أن تحتويها. وتُنسب تعارضات OpenAPI إلى
المواصفة عند غياب التوثيق، وإلى الصفحة عند غياب المسار من المواصفة.

## الأوامر والرايات ورموز الخروج

| الأمر | الغرض |
| --- | --- |
| `stele check` | تشغيل كل الفحوص دون كتابة أي ملف |
| `stele build` | تشغيل الفحوص ثم كتابة الموقع |
| `stele serve` | تشغيل الفحوص والبناء ثم المعاينة المحلية |
| `stele version` | طباعة الإصدار |
| `stele help` | طباعة الاستخدام |

| الراية | الأوامر | الافتراضي | الأثر |
| --- | --- | --- | --- |
| `--src <dir>` | check, build, serve | `docs` | مجلد التوثيق |
| `--out <dir>` | build, serve | `dist` / `.stele/preview` | مجلد الإخراج |
| `--contract <file>` | check, build, serve | `stele.contract.json` إن وُجد | ملف العقد |
| `--title <text>` | build, serve | عنوان `index.md` | عنوان الموقع |
| `--no-contract` | check, build, serve | معطّل | تخطّي العقد وOpenAPI |
| `--no-check` | build, serve | معطّل | تخطّي الفحوص؛ لتصحيح المُولّد فقط |
| `--exclude-drafts` | check, build, serve | معطّل | استبعاد صفحات `draft: true` |
| `--external` | check, build, serve | معطّل | فحص الروابط البعيدة |
| `--strict` | check, build, serve | معطّل | معاملة التحذيرات كأخطاء |
| `--json` | check, build | معطّل | مخرجات قابلة للقراءة آليًا |
| `--quiet` | check, build | معطّل | الأخطاء فقط، دون تحذيرات أو ملخّصات نجاح |
| `--port <number>` | serve | `4173` | المنفذ، و`0` لمنفذ حر |
| `--host <address>` | serve | `127.0.0.1` | عنوان الاستماع |
| `--help`, `-h` | الكل | معطّل | طباعة الاستخدام |
| `--version`, `-v` | الكل | معطّل | طباعة الإصدار |

تمرير راية خارج أمرها ينتهي بالرمز `2` قبل قراءة أي ملف. والاختصاران `-h` و`-v`
هما الوحيدان.

رموز الخروج جزء من الواجهة:

| الرمز | المعنى |
| --- | --- |
| `0` | نجحت كل الفحوص، وكُتب الإخراج في `build` و`serve` |
| `1` | خطأ واحد أو أكثر، أو تحذير واحد مع `--strict` |
| `2` | تعذّر تشغيل الأمر: خطأ استخدام، أو راية أو أمر غير معروف، أو مجلد توثيق مفقود، أو عقد مفقود أو غير مقروء، أو لا صفحات للبناء، أو فشل غير متوقّع |

عقد صريح لا يمكن قراءته أو تحليله يعني الرمز `2`. أما عقد يُحمَّل ويفشل شرطًا
فيعني الرمز `1`.

يطبع `check --json` الكائن `{ ok, summary, diagnostics }`. ويطبع `build --json`
الناجح `{ ok, pages, files, bytes, outDir }`. ويطبع `build --json` الفاشل أو
العقد غير القابل للتحميل `{ ok: false, diagnostics }`.

## الحتمية وسلامة الإخراج

بناءان لمدخل لم يتغيّر متطابقان بايتًا ببايت، بما في ذلك فهرس البحث وترتيب
الملفات. يبني `bun run check:determinism` المجموعة التجريبية مرتين في مجلدين
مؤقتين منفصلين ويقارن كل بايت. ويقرأ البناء ملف `.stele-manifest.json` السابق،
ويحذف فقط الملفات التي ولّدها `Stele` في تشغيل سابق، فلا يمس أي ملف مكتوب يدويًا.

## بنية المستودع

```text
src/
  cli.ts          تحليل الوسائط وتوزيع الأوامر والطباعة
  project.ts      المشي على المجلد والبيانات الأمامية ونموذج الصفحة
  markdown.ts     محلّل Markdown واستخراج الروابط
  frontmatter.ts  محلّل مجموعة YAML والمخطط
  graph.ts        حلّ الروابط
  checks.ts       فحوص الروابط والمراسي واليتيمة والعقد والخارجية
  contract.ts     تحميل العقد والتحقّق منه
  openapi.ts      قراءة OpenAPI وفحص المسارات
  render.ts       قوالب HTML والتنقّل وفهرس الصفحة
  build.ts        الإخراج الحتمي وملف manifest
  serve.ts        خادم المعاينة
  assets.ts       التنسيقات وسكربت البحث المضمّنان
  diag.ts         نموذج التشخيص وتنسيقه
  paths.ts        مسارات نسبية آمنة داخل جذر التوثيق
  slug.ts         قواعد تحويل العناوين إلى معرّفات
  highlight.ts    تلوين الشيفرة بلا اعتماديات
assets/brand/     شعارات Sifr v6 المستخدمة في ملفّي README
docs/             توثيق المشروع نفسه، يفحصه Stele
docs/ar/          النسخة العربية من الصفحات نفسها
fixtures/docs/    مجموعة Lumen، بثماني صفحات مع عقد ومواصفة OpenAPI
fixtures/broken/  مجموعة تفشل عمدًا في ستة فحوص بنيوية
tests/            اختبارات المحلّل والرسم والمراسي والعقد والحتمية وCLI
scripts/          إثبات حتمية البناء ببناءين متتاليين
```

## التحقّق

```console
$ bun run typecheck
$ bun run lint
$ bun test
 134 pass
 0 fail
 331 expect() calls
Ran 134 tests across 10 files.

$ bun run check
stele check: ok - 10 pages, 40 links, 26 contract checks, 0 errors, 0 warnings

$ bun run check:fixtures
stele check: ok - 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings

$ bun run build
stele build: 10 pages, 40 links, 26 contract checks, 0 errors, 0 warnings
stele build: wrote 13 files (149.8 KiB) to dist

$ bun run check:determinism
stele determinism: ok: 13 files byte-identical across two builds
```

يجب أن تنتج `fixtures/broken` ستة أخطاء بالضبط: رابط معطوب، ومرساة مفقودة،
وعنوان مكرّر، ولغة شيفرة مفقودة، وصفحة يتيمة، وحقل بيانات أمامية غير معروف.
ويشغّل CI الفحوص نفسها على كل دفع وطلب سحب، بما في ذلك الفشل المتوقّع.

## ما لا يفعله Stele

- **ليس تطبيق Markdown كاملًا.** يدعم عناوين ATX وsetext، والفقرات، والشيفرة
  المسيّجة والمسافة البادئة، والقوائم المرقّمة وغير المرقّمة، والاقتباسات،
  والجداول، والخطوط الفاصلة، والروابط، والصور، والشيفرة الداخلية، والتشديد،
  والشطب، والروابط التلقائية. وHTML الخام يُهرَّب ولا يُعرض. لا حواشٍ ولا قوائم
  تعريف ولا MDX.
- **ليس محلّل YAML عامًا.** البيانات الأمامية محدودة بالقيم المسطّحة والمصفوفات
  الانسيابية ومصفوفات النصوص الكتلية.
- **لا خدمة بحث نصّي كاملة.** يُنتج البناء فهرس JSON ساكنًا، ويبحث المتصفح في
  العنوان والوصف وعناوين المستوى الثاني وما بعده وأول 1500 حرف من كل صفحة.
  وترتيب النتائج يعتمد أوزانًا ثابتة للحقول. لا تجذيع ولا مطابقة ضبابية ولا خدمة
  بحث خارجية.
- **لا تحقّق عميق من الروابط الخارجية.** يرسل `--external` طلب `HEAD`، ويعود إلى
  `GET` عند `405`/`501`، وينتظر 8 ثوانٍ، ويشغّل ستة طلبات في وقت واحد. ولا يعرض
  الصفحات ولا يفحص محتوى الردود.
- **لا تحقّق من مخططات OpenAPI.** يفحص إصدار المستند و`info` و`paths`
  والاستجابات ومعاملات المسار وتكرار معرّفات العمليات وتغطية المسارات في
  الاتجاهين. ولا يفحص المخططات ولا الأمثلة ولا متطلبات الأمان.
- **لا بناء تزايدي.** كل تشغيل يقرأ الشجرة كلها ويعرضها. وملف manifest يحذف
  المخرجات القديمة فقط.
- **جذر توثيق واحد.** لا إصدارات متعددة ولا سمات ولا إضافات ولا أشجار مصادر
  متعددة. صفحات `docs/ar/` تضبط `lang` و`dir`، لكن التنقّل وتسميات البحث والتذييل
  المولّدة بالإنجليزية.
- **لا تنفيذ للشيفرة.** بيانات مثل `runnable` في سياج ما تُسجَّل ولا تُنفَّذ.
- **لا خادم إنتاجي.** خادم `serve` بلا وضع مراقبة ولا تخزين مؤقت ولا طلبات نطاق.
  وهو للمراجعة المحلية.
- **لا معالجة للأصول.** تُنسخ الملفات غير Markdown بايتًا ببايت. لا تحسين للصور
  ولا بصمات ملفات.
- **لا دعم لـ Node.js.** أداة سطر الأوامر وخادم المعاينة يستهدفان Bun. لا تثبّت
  الحزمة على مضيف يعمل بـ Node فقط.

## الوثائق

توثيق المنتج داخل `docs/`، ويفحصه `Stele` نفسه:

- [فهرس التوثيق](docs/index.md)
- [ابدأ العمل](docs/guide/getting-started.md)
- [الفحوص](docs/guide/checks.md)
- [العقود](docs/guide/contracts.md)
- [مرجع سطر الأوامر](docs/reference/cli.md)
- [التوثيق بالعربية](docs/ar/index.md)

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="assets/brand/lockup-horizontal-light.svg"><img src="assets/brand/lockup-horizontal-dark.svg" alt="Sifr" width="240"></picture><br><sub><a href="https://sifr.is-a.dev/p/stele/">Stele</a> · part of <a href="https://sifr.is-a.dev">Sifr</a> · <a href="assets/brand/README.md">Brand assets</a></sub></p>

## الترخيص

MIT. حقوق النشر (c) 2026 Mohamed Salahy. راجع [LICENSE](LICENSE).
