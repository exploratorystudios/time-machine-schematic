`KaTeX_Main-Regular.ttf` and `KaTeX_Main-Bold.ttf` come from KaTeX (https://github.com/KaTeX/KaTeX),
copied from `node_modules/katex/dist/fonts`. KaTeX's fonts are licensed under the SIL Open Font
License 1.1; its code is MIT.

The headless renderer draws figure text with a system sans (Arial, Helvetica, DejaVu Sans,
Liberation Sans) when one is installed and falls back to these, so a render never fails for want
of a font.
