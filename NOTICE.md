# NOTICE — third-party content

This repository ships Quran text and recitation timing data. None of it is ours, and none of it
is modified. The terms below come from each source.

## Quran text — Tanzil Project

Source: <https://tanzil.net/> · downloaded from <https://tanzil.net/pub/download/>
License: Creative Commons Attribution 3.0 · <https://tanzil.net/docs/text_license>

The following notice is part of the Tanzil text and is reproduced here as the license requires:

```
  Tanzil Quran Text
  Copyright (C) 2007-2021 Tanzil Project
  License: Creative Commons Attribution 3.0

  This copy of the Quran text is carefully produced, highly
  verified and continuously monitored by a group of specialists
  in Tanzil Project.

  TERMS OF USE:

  - Permission is granted to copy and distribute verbatim copies
    of this text, but CHANGING IT IS NOT ALLOWED.

  - This Quran text can be used in any website or application,
    provided that its source (Tanzil Project) is clearly indicated,
    and a link is made to tanzil.net to enable users to keep
    track of changes.

  - This copyright notice shall be included in all verbatim copies
    of the text, and shall be reproduced appropriately in all files
    derived from or containing substantial portion of this text.

  Please check updates at: http://tanzil.net/updates/
```

Practical consequences for this project:

- The text is stored verbatim in `content/quran-uthmani.txt`. No normalisation, no diacritic
  stripping, no reshaping. `content/quran-uthmani.json` is a mechanical parse of that file.
- `content/checksums.json` records the sha256 of the raw text, and `tools/verify-content.mjs`
  fails the build if the committed text ever stops matching the dataset.
- Any app screen that shows the text also credits Tanzil with a link.

## Surah metadata — Tanzil

Source: <https://tanzil.net/res/text/metadata/quran-data.js>
Copyright (C) 2008-2009 Tanzil.info · License: Creative Commons Attribution 3.0
Stored verbatim as `content/quran-data.js`; parsed, not modified.

## Recitation timings — MP3Quran

Source: <https://docs.mp3quran.net/> · API `https://api.mp3quran.net/v4`
The site states that all rights are available to everyone and that copying material or using any
URL from the site is allowed (<https://www.mp3quran.net/eng/contact-us>). There is no detailed
terms page, so a written confirmation is worth keeping on file before a commercial release.

The timing files in `content/timings/` are the API's own numbers, unmodified. Where the API's
data disagrees with the mushaf (see `content/timings/report.md`), the disagreement is recorded
rather than corrected.

## Mushaf pages — King Fahd Complex (not bundled yet)

The digital Madinah Mushaf is published for use in applications
(<https://qurancomplex.gov.sa/mushaf-printing>). Not included in this repository.

## Not covered here

Translations and tafsir are deliberately absent. Each translation carries its own terms, and
they have to be checked one by one before anything is shipped.
