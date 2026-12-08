#!/usr/bin/env python3
"""Generate the code-browser artifact from the enterprise repo.

Generated, not hand-written, so the browsable copy cannot drift from the files on
disk. Re-run after any change to enterprise/.
"""
import io, json, os, re, html, sys

# Paths are worked out from this file's own location, so a clone anywhere works.
# They used to be absolute paths into one laptop's home directory, which is the
# kind of thing that only breaks for somebody else.
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
ROOT = os.path.join(REPO, 'enterprise')
OUT  = os.path.join(HERE, 'code', 'index.html')
TMPL = os.path.join(HERE, 'code-browser.tmpl.html')

SKIP_DIRS = {'node_modules', 'dist', '.git'}
SKIP_FILES = {'package-lock.json'}

LANG = {'.ts':'ts', '.json':'json', '.md':'md', '.dax':'dax', '.bicep':'bicep'}

BLURB = {
 'functions/src/domain': 'The firm’s actual logic. Real, and covered by the 122 tests.',
 'functions/src/connectors': 'Real shapes, stubbed bodies. The comments are the deliverable.',
 'functions/src/lib': 'Plumbing. The patterns matter more than the code.',
 'functions/src/http': 'The API surface, and where authorisation is actually enforced.',
 'functions/src/timers': 'The nightly orchestration and its integrity assertions.',
 'functions/tests': '122 tests encoding the invariants the prototype is checked against.',
 'dataverse': 'Schema design and the security roles that make the reporting ceiling real.',
 'powerbi': 'DAX that deliberately duplicates the TypeScript. See the warning at the top.',
 'infra': 'Four resources, one managed identity, no Dataverse secret anywhere.',
 'docs': 'The decisions the firm has to make. Read OPEN-QUESTIONS first.',
 '': 'Start here.',
}

def collect():
    files = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for fn in sorted(filenames):
            if fn in SKIP_FILES: continue
            ext = os.path.splitext(fn)[1]
            if ext not in LANG: continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, ROOT)
            text = io.open(full, encoding='utf-8').read()
            files.append({
                'path': rel.replace(os.sep, '/'),
                'dir': os.path.dirname(rel).replace(os.sep, '/'),
                'name': fn,
                'lang': LANG[ext],
                'lines': text.count('\n') + 1,
                'text': text,
            })
    return files

TODO_RE = re.compile(
    r'(?:ENTERPRISE TODO|ENTERPRISE TODO — in order)\s*\n\s*\*?\s*-+\s*\n(.*?)(?=\n\s*\*/)',
    re.S)

def todos(files):
    """Pull every ENTERPRISE TODO block into one checklist."""
    out = []
    for f in files:
        for m in TODO_RE.finditer(f['text']):
            body = m.group(1)
            lines = [re.sub(r'^\s*\*\s?', '', l).rstrip() for l in body.split('\n')]
            items, cur = [], None
            for l in lines:
                num = re.match(r'^\s*(\d+)\.\s+(.*)$', l)
                if num:
                    if cur: items.append(cur)
                    cur = num.group(2)
                elif re.match(r'^\s*-\s+', l):
                    if cur: items.append(cur)
                    cur = re.sub(r'^\s*-\s+', '', l)
                elif cur is not None and l.strip():
                    cur += ' ' + l.strip()
            if cur: items.append(cur)
            if items:
                out.append({'path': f['path'], 'items': items})
    return out

TS_KW = r'\b(?:abstract|as|async|await|break|case|catch|class|const|continue|default|delete|do|else|enum|export|extends|false|finally|for|from|function|if|implements|import|in|instanceof|interface|is|keyof|let|new|null|of|private|public|readonly|return|satisfies|static|super|switch|this|throw|true|try|type|typeof|undefined|void|while|yield)\b'
DAX_KW = r'\b(?:VAR|RETURN|CALCULATE|SUMX|FILTER|SUM|MAX|MIN|INT|ROUND|SWITCH|TRUE|FALSE|IF|ISBLANK|COALESCE|SELECTEDVALUE|VALUES|RELATED|DATEDIFF|TODAY|LOOKUPVALUE|USERPRINCIPALNAME|DAY|IN)\b'

def highlight(text, lang):
    """Tokenise once over the escaped source. Comments and strings win over keywords."""
    esc = html.escape(text, quote=False)
    if lang == 'md':
        # Headings, inline code, table pipes, links -- enough to read structure.
        out = []
        for line in esc.split('\n'):
            if re.match(r'^#{1,6} ', line):
                out.append('<span class="h">' + line + '</span>')
            elif line.startswith('|'):
                out.append('<span class="tb">' + line + '</span>')
            elif re.match(r'^\s*[-*] ', line) or re.match(r'^\s*\d+\. ', line):
                out.append(re.sub(r'`([^`]+)`', r'<span class="s">`\1`</span>', line))
            else:
                out.append(re.sub(r'`([^`]+)`', r'<span class="s">`\1`</span>', line))
        return '\n'.join(out)

    if lang == 'json':
        pat = re.compile(r'(&quot;(?:[^&\\]|\\.|&(?!quot;))*&quot;)(\s*:)?|(\b-?\d+(?:\.\d+)?\b)|(\btrue\b|\bfalse\b|\bnull\b)')
        def j(m):
            if m.group(1):
                cls = 'k' if m.group(2) else 's'
                return '<span class="%s">%s</span>%s' % (cls, m.group(1), m.group(2) or '')
            if m.group(3): return '<span class="n">%s</span>' % m.group(3)
            return '<span class="kw">%s</span>' % m.group(4)
        return pat.sub(j, esc)

    if lang == 'dax':
        pat = re.compile(r'(//[^\n]*)|(&quot;[^&]*&quot;)|(' + DAX_KW + r')|(\[[^\]]+\])|(\b\d+\b)')
        def d(m):
            if m.group(1): return '<span class="c">%s</span>' % m.group(1)
            if m.group(2): return '<span class="s">%s</span>' % m.group(2)
            if m.group(3): return '<span class="kw">%s</span>' % m.group(3)
            if m.group(4): return '<span class="k">%s</span>' % m.group(4)
            return '<span class="n">%s</span>' % m.group(5)
        return pat.sub(d, esc)

    # ts and bicep
    kw = TS_KW if lang == 'ts' else r'\b(?:param|var|resource|output|module|targetScope|existing|if|for|in)\b'
    pat = re.compile(
        r'(/\*.*?\*/)'                       # block comment
        r'|(//[^\n]*)'                       # line comment
        r"|(&#x27;(?:[^&\\]|\\.)*?&#x27;|'(?:[^'\\]|\\.)*?'|`(?:[^`\\]|\\.)*?`)"  # strings
        r'|(' + kw + r')'
        r'|(\b[A-Z][A-Za-z0-9_]*\b)'         # types / resources
        r'|(\b\d[\d_]*(?:\.\d+)?\b)',        # numbers
        re.S)
    def t(m):
        if m.group(1): return '<span class="c">%s</span>' % m.group(1)
        if m.group(2): return '<span class="c">%s</span>' % m.group(2)
        if m.group(3): return '<span class="s">%s</span>' % m.group(3)
        if m.group(4): return '<span class="kw">%s</span>' % m.group(4)
        if m.group(5): return '<span class="ty">%s</span>' % m.group(5)
        return '<span class="n">%s</span>' % m.group(6)
    return pat.sub(t, esc)

def main():
    files = collect()
    for f in files:
        f['html'] = highlight(f['text'], f['lang'])
        del f['text']
    payload = {
        'files': files,
        'todos': todos(collect()),
        'blurb': BLURB,
        'totalLines': sum(f['lines'] for f in files),
    }
    data = json.dumps(payload, ensure_ascii=False).replace('</', '<\\/')

    tmpl = io.open(TMPL,
                   encoding='utf-8').read()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    io.open(OUT, 'w', encoding='utf-8').write(tmpl.replace('/*__DATA__*/', data))
    print('wrote %s  (%d files, %d lines, %d TODO blocks)'
          % (OUT, len(files), payload['totalLines'], len(payload['todos'])))

if __name__ == '__main__':
    main()
