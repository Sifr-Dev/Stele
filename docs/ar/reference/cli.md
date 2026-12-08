---
title: مرجع سطر الأوامر
description: الأوامر والرايات ورموز الخروج والمخرجات المرصودة لأداة stele.
order: 90
lang: ar
dir: rtl
tags:
  - reference
  - arabic
updated: 2025-10-18
---

# مرجع سطر الأوامر

للأداة ثلاثة أوامر عاملة. كل الرايات بالصيغة الطويلة، ولا يوجد من الاختصارات
إلا `-h` و`-v`. الرايات والأوامر غير المعروفة، والرايات المستخدمة خارج أمرها،
تُنهي التنفيذ بالرمز `2` دون المساس بنظام الملفات.

## الصيغة العامة

```bash title="الصيغة العامة"
stele build [--src docs] [--out dist] [--contract file] [--title text]
stele check [--src docs] [--contract file] [--external] [--strict] [--json]
stele serve [--src docs] [--out .stele/preview] [--port 4173] [--host 127.0.0.1]
```

## الخيارات

| الخيار | الأوامر | الافتراضي | الأثر |
| --- | --- | --- | --- |
| `--src` | الكل | `docs` | مجلد التوثيق المراد تحميله |
| `--out` | build, serve | `dist` / `.stele/preview` | مجلد الإخراج |
| `--contract` | الكل | `stele.contract.json` إن وُجد | ملف العقد |
| `--title` | build, serve | عنوان `index.md` | عنوان الموقع في الترويسة |
| `--no-contract` | الكل | معطّل | تخطّي فحوص العقد وOpenAPI |
| `--no-check` | build, serve | معطّل | تخطّي الفحوص؛ للتصحيح فقط |
| `--exclude-drafts` | الكل | معطّل | استبعاد الصفحات ذات `draft: true` |
| `--external` | check, build, serve | معطّل | فحص الروابط البعيدة |
| `--strict` | check, build, serve | معطّل | معاملة التحذيرات كأخطاء |
| `--json` | check, build | معطّل | مخرجات قابلة للقراءة آليًا |
| `--quiet` | check, build | معطّل | الأخطاء فقط، دون تحذيرات أو ملخّصات نجاح |
| `--port` | serve | `4173` | المنفذ؛ و`0` يختار منفذًا حرًا |
| `--host` | serve | `127.0.0.1` | عنوان الاستماع |
| `--help`, `-h` | الكل | معطّل | طباعة الاستخدام |
| `--version`, `-v` | الكل | معطّل | طباعة الإصدار |

تمرير راية خارج أمرها ينتهي بالرمز `2` قبل قراءة أي ملف. وينفّذ `serve` الفحوص
وبناءً كاملًا قبل أن يبدأ الاستماع. وفشل الفحص يعني عدم تشغيل الخادم.

## رموز الخروج

| الرمز | المعنى |
| --- | --- |
| `0` | نجحت الفحوص، وكُتب الإخراج في حال build/serve |
| `1` | خطأ واحد على الأقل، أو تحذير مع `--strict` |
| `2` | خطأ استخدام، أو مجلد توثيق مفقود، أو عقد مفقود أو غير مقروء، أو لا صفحات للبناء، أو فشل غير متوقّع |

## مخرجات مرصودة

فحص ناجح لمجموعة `fixtures/docs` المرفقة مع تفعيل العقد:

```console title="stele check"
$ stele check --src fixtures/docs --contract fixtures/docs/stele.contract.json
stele check: ok - 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings
```

ويطبع البناء الملخّص نفسه مع عدد الملفات المكتوبة:

```console title="stele build"
$ stele build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist
stele build: 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings
stele build: wrote 12 files (75.5 KiB) to dist
```

توجد مجموعة `fixtures/broken` لإظهار مخرجات الفشل. تُفحص دون عقد، فلا تظهر إلا
الأخطاء البنيوية:

```text title="stele check --src fixtures/broken --no-contract"
fixtures/broken/guide/setup.md:15 error[duplicate-heading] heading "Duplicate" produces duplicate id "duplicate" (first used on line 11)
  hint: rename the heading or give it an explicit id with {#custom-id}
fixtures/broken/guide/setup.md:19 error[code-language-missing] fenced code block has no language
  hint: annotate the fence, e.g. ```bash
fixtures/broken/index.md:11 error[broken-link] cannot resolve "guide/missing.md": file not found: guide/missing.md
  hint: relative links resolve against the page directory; root-relative links start with / and are measured from the docs root
fixtures/broken/index.md:12 error[missing-anchor] page guide/setup.md has no anchor "#no-such-section"
  hint: known ids: setup, duplicate, duplicate-1
fixtures/broken/reference/notes.md:1 error[orphan-page] page is not reachable from index.md
  hint: link it from the landing page or another reachable page
fixtures/broken/reference/notes.md:5 error[frontmatter-invalid] status: unknown field; allowed fields are title, description, order, tags, draft, updated, lang, dir
stele check: failed - 3 pages, 3 links, 6 errors, 0 warnings
```

يعيد `check --json` الكائن `{ ok, summary, diagnostics }` مع النصوص نفسها ورمز
الخروج نفسه، فيمكن لـ CI أرشفة النسخة القابلة للقراءة آليًا. ويعيد
`build --json` الناجح `{ ok, pages, files, bytes, outDir }`، ويعيد
`build --json` الفاشل أو العقد غير القابل للتحميل `{ ok: false, diagnostics }`.

## الحتمية

بناءان لمدخلات لم تتغيّر متطابقان بايتًا ببايت، بما في ذلك فهرس البحث وترتيب
الملفات. الملف الوحيد الذي يتغيّر بين بناءين هو `.stele-manifest.json`، وذلك
فقط عندما تتغيّر مجموعة المخرجات. والبناء من جديد يحذف الملفات المولّدة سابقًا
التي لم تعد تُنتج، ولا يحذف أي ملف لم تكتبه الأداة.

## الخطوات التالية

- [الفحوص](../guide/checks.md)
- [العقود](../guide/contracts.md)
- [ابدأ العمل](../guide/getting-started.md)
- [نسخة CLI بالإنجليزية](../../reference/cli.md)

