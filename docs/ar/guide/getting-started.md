---
title: ابدأ العمل
description: أنشئ مجلد توثيق، واكتب صفحة، وأنتج موقعًا ثابتًا حتميًا.
order: 60
lang: ar
dir: rtl
tags:
  - guide
  - arabic
updated: 2025-01-06
---

# ابدأ العمل

يتوقّع `Stele` مجلدًا من ملفات Markdown، وملف عقد اختياريًا. لا يوجد ملف إعداد
ولا نظام إضافات.

## المتطلبات

- Bun بإصدار 1.1 أو أحدث.
- مجلد توثيق يحتوي على `index.md` على الأقل.
- اختياريًا: ملف `stele.contract.json` في جذر المستودع.

الأداة نفسها بلا اعتمادات وقت تشغيل. أما TypeScript وتعريفات أنواع Bun فهي
اعتمادات تطوير فقط.

## أنشئ أصغر مجموعة توثيق

```bash title="صفحتان وعقد"
mkdir -p docs/guide
```

ملف `docs/index.md`:

```markdown title="docs/index.md"
---
title: Acme
description: Acme product documentation.
order: 0
---

# Acme

Start with [installation](guide/install.md#verify).
```

ملف `docs/guide/install.md`:

```markdown title="docs/guide/install.md"
---
title: Install
description: Install the Acme CLI.
order: 10
---

# Install

## Verify

Run `acme --version`.
```

يُحلّ الرابط `guide/install.md#verify` بالنسبة إلى `index.md`، ويطابق `#verify`
المعرّف المولّد من عنوان `Verify`.

## اكتب صفحة

frontmatter إلزامي ويُتحقّق منه كمخطط:

| الحقل | النوع | مطلوب | ملاحظات |
| --- | --- | --- | --- |
| `title` | نص | نعم | من 1 إلى 120 حرفًا؛ يُستخدم في التنقل وفي `<title>` |
| `description` | نص | نعم | من 1 إلى 200 حرفًا؛ يُستخدم في البحث وفي وصف الصفحة |
| `order` | عدد صحيح | نعم | من 0 إلى 9999؛ الأصغر يُعرض أولًا |
| `tags` | مصفوفة نصوص | لا | حرة الصياغة، وتُفهرس في البحث |
| `draft` | منطقي | لا | تُبنى صفحات المسودة إلا عند تمرير `--exclude-drafts` |
| `updated` | `YYYY-MM-DD` | لا | يُعرض في تذييل الصفحة |
| `lang` | نص | لا | وسم اللغة لـ `<html lang>`، مثل `ar`؛ الافتراضي `en` |
| `dir` | `ltr` أو `rtl` | لا | اتجاه النص لـ `<html dir>`؛ الافتراضي `ltr` |

أي حقل غير معروف يُعدّ خطأً. الخرائط المتداخلة مرفوضة؛ استخدم `tags` أو ملف
بيانات منفصلًا بدلًا منها. ويجب أن يكون لكل صفحة اسم ملف فريد بأحرف صغيرة
بصيغة kebab-case ينتهي بـ `.md`.

الصفحة المكتوبة من اليمين إلى اليسار تضبط `lang: ar` و`dir: rtl`، وتبقى كتل
الشيفرة المسيّجة باتجاه `ltr` كي تظل الأوامر والشيفرة مقروءة داخل النص العربي.

دعم Markdown محدود عن قصد: عناوين ATX وsetext، وفقرات، وشيفرة مسيّجة ومسافة
بادئة، وقوائم مرقّمة وغير مرقّمة، واقتباسات، وجداول بأنابيب، وخطوط فاصلة،
وروابط، وصور، وشيفرة داخلية، وتشديد، وشطب، وروابط تلقائية. أما HTML الخام
فيُهرَّب ولا يُعرض.

## ابنِ الموقع

```bash title="البناء والمعاينة"
stele build --src docs --out dist
stele serve --src docs --out .stele/preview --port 4173
```

يكتب البناء:

- ملف HTML واحدًا لكل صفحة مع الحفاظ على بنية المجلدات.
- `_stele/style.css` و`_stele/search.js`.
- `_stele/search-index.json`.
- كل ملف غير Markdown من مجلد التوثيق مع الحفاظ على مساره.
- `.stele-manifest.json` الذي يسجّل ما تم توليده.

العنوان الذي يطابق نصّه قيمة `title` في frontmatter لا يُعرض مرتين: القالب
يوفّر `<h1>` للصفحة، فيُتخطّى العنوان المكرر في متن الصفحة.

## الخطوات التالية

اقرأ [الفحوص](checks.md) لمعرفة ما يُفشل البناء، أو انتقل مباشرة إلى
[صيغة العقد](contracts.md).

- [نسخة البدء بالإنجليزية](../../guide/getting-started.md)
