# WTeX: machine requirements and recommendations

Updated 22/12/2026 (WTeX under development, version 0.2). Portuguese version: [pt-BR](pt-BR/REQUISITOS.txt).

**How to read this document**

- **[measured]** a number measured on the development computer (Intel Core i5-7200U, 2 cores / 4 threads, 7.9 GB RAM, SSD, Windows 10).
- **[reported]** a number reported by the program itself or by the component's website (not measured here).
- **[estimated]** a reasonable estimate from the measured numbers; confirm on your machine.

WTeX runs entirely on your computer (local server + window). Nothing from your documents leaves the machine unless you download components
(LaTeX, OCR models, LanguageTool…): the internet is used only for those downloads and for installing missing LaTeX packages.

## 1. Minimum (works, with limitations)

| Item | Requirement |
|---|---|
| System | Windows 10 64-bit or newer. The code is Python and HTML and was tested on Windows only; Linux/macOS were not tested. |
| Processor | 2 cores, ~2.5 GHz (like the i5-7200U) [measured: workable]. |
| Memory | 4 GB RAM. With 4 GB, editing, PDF and compilation work; do NOT run LanguageTool, TexTeller OCR and WLean at the same time. |
| Disk | 5 GB free, preferably SSD (a regular HDD makes compilation and opening PDFs slower). |
| Screen | 1280 x 720. In a narrow window WTeX rearranges the bars, but it gets tight. |
| Software | Python 3.10 or newer + MiKTeX (or TeX Live) to produce PDFs. Edge/WebView2 (already in Windows 10/11) for the frameless window. |

What is left out with the minimum:

- LanguageTool (grammar review): use the built-in "WTeX rules" reviewer, which needs nothing.
- TexTeller formula OCR (~2 GB of memory): use the light pix2text-mfr or rapid_latex_ocr engine.
- WLean/Lean (formal verification): needs ~10 GB of disk [measured: the `dados/wlean` folder is 10.2 GB].
- Very large documents (thousands of pages) and many files open at once.

## 2. Ideal (everything on, no waiting)

| Item | Recommendation |
|---|---|
| System | Windows 11 64-bit, up to date. |
| Processor | 4 physical cores or more (recent Core i5 / Ryzen 5). LaTeX compilation and OCR use 1–2 cores; several processes run together. |
| Memory | 16 GB RAM (8 GB already helps a lot). Measured reference: LanguageTool (Java) alone uses ~1.0 GB [measured]; TexTeller asks for ~2 GB [reported by the program]. |
| Disk | NVMe SSD with 30 GB free: LaTeX (MiKTeX/TeX Live) + LanguageTool (400 MB unpacked) + OCR models (1.3 GB) + Pandoc (230 MB) + WLean/Lean (10 GB) + PDF and compilation caches (each large document keeps 300–500 MB in `dados/build`) [measured]. |
| Screen | 1920 x 1080 or larger; PDF and Visual side by side need width. High-density screens (DPR 1.5–2) automatically get a sharper PDF (up to 400 dpi). |
| Software | Python 3.10+, an up-to-date MiKTeX, Java 17+ (WTeX finds the one from Android Studio, Adoptium, Microsoft etc., or downloads one just for itself), the Python package pypdfium2 (PDF pages 5 to 9 times faster: ~0.1–0.2 s per page against ~1 s with pdftoppm) [measured]. |
| Graphics card | Not needed. 3D graphics and simulations use the CPU (canvas/pygame). |

## 3. Reference times (development machine, close to the minimum)

| Operation | Time |
|---|---|
| Compile a small document (1 page) | ~1.1 s per pdflatex pass (2nd compilation of the same file: ~1.5 s in total) [measured] |
| Compile 2 thousand lines / 137 pages (233 KB) | 7.4 s the first time (LaTeX runs 3 times because of the table of contents and references), 2.6 s afterwards [measured] |
| Compile 7 thousand lines / 437 pages (751 KB) | 14.6 s the first time, 6.6 s afterwards [measured] |
| Open the 7-thousand-line text in Visual mode | 0.4 s [measured] |
| Type in a 7-thousand-line text | under 40 ms per key; a freeze of ~300 ms after you stop typing (141 ms with 2 thousand lines) [measured] |
| Open 30 `.tex` files of 2–3 thousand lines | ~190 ms each; +36 MB of memory; switching tabs ~40 ms [measured] |
| TikZ drawing (Graphics tab) | ~2 s per drawing (7 s when the preamble is new), 3.6 s with 400 elements [measured] |
| Matplotlib graph | 2–3 s per run [measured] |
| PDF page on screen | 0.16–0.45 s per new page with pypdfium2 [measured] |
| LanguageTool: start the server | ~5 s [measured]; first check of each language 9–22 s (loads the rules), then 0.2–1.5 s [measured] |
| TexAnalyst (Library): start the server | ~1.1 s [measured] |

With 4 cores / 16 GB expect shorter times [estimated]; with a regular HDD and 4 GB, longer ones [estimated].

## 4. Disk use per component (approximate)

| Component | Size |
|---|---|
| WTeX (program) | a few tens of MB |
| MiKTeX (basic + packages on demand) | 1–3 GB [estimated; from the MiKTeX site] |
| LanguageTool 6.9 | 262 MB downloaded, ~400 MB unpacked [measured] |
| Java 17 (only if you do not have it) | ~55 MB [reported] |
| Harper (English reviewer, optional) | ~15 MB, no Java and no relevant memory [reported by the project site; tested: ~1 s on the first check, 0.04 s afterwards] |
| pypdfium2 | a few MB |
| OCR models | TexTeller 1.25 GB; pix2text-mfr 120 MB; rapid_latex_ocr already included [reported by the program] |
| Pandoc (conversions) | 230 MB [measured] |
| WLean (Lean 4 + Mathlib) | ~10 GB [measured] |
| Caches | `dados/build` (PDF and page images per document) 300–500 MB per large document [measured]; TikZ formats 16 MB each (up to 6) [measured] |

## 5. Memory use (approximate, with WTeX open)

| Process | Memory |
|---|---|
| WTeX Python server | 80–120 MB [measured: 78 MB] |
| Window/Browser (interface) | 200–500 MB, grows with long PDFs; pages far from the screen are unloaded [measured: JS heap 55–90 MB] |
| LanguageTool (Java) | ~1.0 GB while running (turns itself off after 15 min without use) [measured] |
| TexTeller (OCR) | ~2 GB while reading [reported] |
| pdflatex | 100–300 MB per compilation [estimated] |

## 6. Tips for weaker machines

- In Tools > Grammar, choose the "WTeX rules (built-in)" reviewer and turn automatic checking off.
- In OCR engines, prefer pix2text-mfr (fast and light) to TexTeller.
- Keep few large PDFs/files open at the same time and close the Library mode (TexAnalyst) when you do not need it.
- Install pypdfium2 (`pip install pypdfium2`): it is the biggest improvement in PDF scrolling and sharpness.
- Leave 5–10 GB free on the system disk: MiKTeX and the caches grow with use.
- If the disk is full, delete the `dados/build` folder (it only holds caches; WTeX recreates it).

## 7. What has not been tested yet

- Linux and macOS.
- Machines with 4 GB of RAM or a regular HDD (the minimums above are prudent estimates, not tests).
- Real 4K / DPR 2 screens (the choice of PDF resolution by DPR was verified in code, not on such a screen).
- Continuous PDF scrolling with the window visible on documents of 500+ pages.
