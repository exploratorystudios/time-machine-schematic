#!/usr/bin/env python3
"""Build toolkit.html from the lab's index.html.

The Time Machine Toolkit runs the Temporal Field Lab's own physics and 3D views, but replaces the
level menu and settings rail with one component library (toolkit.js) and a part-info card.
Rebuild after any change to index.html:  python3 build-toolkit.py
"""
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
s = (HERE / 'index.html').read_text()

def sub(pattern, repl, flags=re.S):
    global s
    new, n = re.subn(pattern, repl, s, count=1, flags=flags)
    if n != 1:
        raise SystemExit('pattern not found: ' + pattern[:60])
    s = new

sub(r'<title>[^<]*</title>', '<title>Time Machine Toolkit</title>')
sub(r'(<link rel="stylesheet" href="lab.css">)', r'\1\n<link rel="stylesheet" href="toolkit.css">')
sub(r'<body([^>]*)>', lambda m: '<body' + (m.group(1).replace('class="', 'class="toolkit ') if 'class="' in m.group(1) else m.group(1) + ' class="toolkit"') + '>')
# Header: the toolkit's own title and links; the lab's level menu stays (hidden) because the engine reads it.
sub(r'<div class="brand">.*?</div>',
    '<div class="brand"><h1>Time Machine Toolkit</h1><p>Every component of the Time Stasis Chamber, alone and assembled.</p></div>')
sub(r'<nav class="links"[^>]*>.*?</nav>',
    '<nav class="links" aria-label="Toolkit links"><a href="../../interplanetary-explainer-absurd/index.html">Explainer</a>'
    '<a href="index.html">Full lab</a><a href="#ticking-title" hidden>Clock race</a></nav>')
# Start on Level 1 (cheap) instead of the twelve-ring formation; the toolkit then opens its first part.
s = s.replace('<option value="7" selected>', '<option value="7">', 1)
sub(r'<option value="1">1 · Single chamber', '<option value="1" selected>1 · Single chamber')
# Library column and the info card at the top of the readings column.
sub(r'(<main class="lab">)', r'\1\n  <nav id="kit-library" class="panel kit-library" aria-label="Component library"></nav>')
sub(r'(<div class="readouts">)', r'\1\n    <section id="kit-info" class="panel kit-info" aria-live="polite"></section>')
# A stage for the toolkit's own scenes (parts the lab has no view of yet).
sub(r'(<section class="panel stage spatial"[^>]*>)', r'''\1
    <header id="kit-stage-head" class="kit-stage-head"><p id="kit-step" class="kit-step"></p><h2 id="kit-title"></h2><p id="kit-line" class="muted"></p></header>''')
sub(r'(<p id="map-note" class="muted"></p>)', r'''<p id="kit-caption" class="kit-caption"></p>
      <nav id="kit-steps" class="kit-steps" aria-label="Build steps"><button type="button" id="kit-prev"></button><button type="button" id="kit-next"></button></nav>
      \1''')
sub(r'(<canvas id="field"[^>]*></canvas>)',
    r'\1\n      <div id="kit-scene" hidden><canvas id="kit-canvas" role="img" aria-label="Toolkit scene"></canvas>'
    r'<div id="kit-scene-controls" class="toolbar kit-scene-controls"></div></div>')
sub(r'(<script src="layout.js" defer></script>)', r'\1\n<script src="toolkit.js" defer></script>')

(HERE / 'toolkit.html').write_text(s)
print('wrote', HERE / 'toolkit.html')

# The explainer's companion copy: interplanetary-explainer-absurd/time_machine.html, with the engine in lab/.
import shutil, sys
if '--explainer' in sys.argv:
    out = HERE.parent.parent / 'interplanetary-explainer-absurd'
    lab = out / 'lab'
    lab.mkdir(exist_ok=True)
    e = s
    e = re.sub(r'<script src="([^"/]+\.js)"', r'<script src="lab/\1"', e)
    e = re.sub(r'<link rel="stylesheet" href="([^"/]+\.css)">', r'<link rel="stylesheet" href="lab/\1">', e)
    e = e.replace('<a href="../../interplanetary-explainer-absurd/index.html">Explainer</a>', '<a href="index.html">Explainer</a>')
    e = e.replace('<a href="index.html">Full lab</a>', '<a href="temporal-mechanics.html">Technical paper</a>')
    e = e.replace('href="orbits.html"', 'href="index.html#step-13"')
    e = re.sub(r'<body([^>]*)>', lambda m: '<body' + m.group(1) + ' data-explainer="index.html">', e, count=1)
    for name in re.findall(r'(?:src|href)="lab/([^"]+)"', e):
        shutil.copy2(HERE / name, lab / name)
    (out / 'time_machine.html').write_text(e)
    print('wrote', out / 'time_machine.html', 'and', len(list(lab.iterdir())), 'engine files in', lab)
