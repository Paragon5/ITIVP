# -*- coding: utf-8 -*-
import os
import re
import copy
import sys
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = r'C:\Users\endsk\node-lab1'
DOCX = os.path.join(ROOT, 'Курсовая_работа_ИТиВП_Гаркович_320601.docx')
TEXT_WIDTH_CM = 16.5

LATIN_RE = re.compile(
    r'https?://[^\s,;)]+'
    r'|[A-Za-z0-9_.+-]+@[A-Za-z0-9_.-]+\.[A-Za-z]{2,}'
    r'|/[A-Za-z0-9_./:@+-]+'
    r'|[A-Za-z][A-Za-z0-9_]*(?:[./:@-][A-Za-z0-9_]+)*\+?'
)


def configure_toc_styles(doc):
    for lvl in (1, 2, 3):
        for name in (f'toc {lvl}', f'TOC {lvl}'):
            try:
                st = doc.styles[name]
            except KeyError:
                continue
            st.font.name = 'Times New Roman'
            st.font.size = Pt(12)
            st.font.bold = False
            st.font.color.rgb = RGBColor(0, 0, 0)
            pf = st.paragraph_format
            pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
            pf.left_indent = Cm(0.6 * (lvl - 1))
            pf.first_line_indent = Cm(0)
            pf.line_spacing = 1.0
            pf.space_before = Pt(0)
            pf.space_after = Pt(0)
            pf.tab_stops.add_tab_stop(Cm(TEXT_WIDTH_CM), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)


def make_run(template_r, text, italic):
    new_r = copy.deepcopy(template_r)
    rpr = new_r.find(qn('w:rPr'))
    for child in list(new_r):
        if child.tag != qn('w:rPr'):
            new_r.remove(child)
    if rpr is None:
        rpr = OxmlElement('w:rPr')
        new_r.insert(0, rpr)
    existing_i = rpr.find(qn('w:i'))
    if italic:
        if existing_i is None:
            rpr.append(OxmlElement('w:i'))
        existing_i = rpr.find(qn('w:i'))
        existing_i.set(qn('w:val'), 'true')
    # добавляем текст, табуляции и разрывы строк
    parts = re.split(r'(\t|\n)', text)
    for part in parts:
        if part == '':
            continue
        if part == '\t':
            new_r.append(OxmlElement('w:tab'))
        elif part == '\n':
            new_r.append(OxmlElement('w:br'))
        else:
            t = OxmlElement('w:t')
            t.set(qn('xml:space'), 'preserve')
            t.text = part
            new_r.append(t)
    return new_r


def italicize_paragraph(p):
    style_name = p.style.name if p.style is not None else ''
    if style_name in ('Listing', 'ListingSmall'):
        return
    if p._p.xpath('.//w:drawing'):
        return
    for r_elem in list(p._p.xpath('./w:r')):
        # python-docx run wrapper
        from docx.text.run import Run
        run = Run(r_elem, p)
        text = run.text
        if not text or not LATIN_RE.search(text):
            continue
        segments = []
        pos = 0
        for m in LATIN_RE.finditer(text):
            if m.start() > pos:
                segments.append((text[pos:m.start()], False))
            segments.append((m.group(0), True))
            pos = m.end()
        if pos < len(text):
            segments.append((text[pos:], False))
        if not segments:
            continue
        parent = r_elem.getparent()
        idx = parent.index(r_elem)
        parent.remove(r_elem)
        for offset, (seg, is_latin) in enumerate(segments):
            nr = make_run(r_elem, seg, is_latin)
            parent.insert(idx + offset, nr)


def format_toc_paragraphs(doc):
    for p in doc.paragraphs:
        name = p.style.name if p.style is not None else ''
        if name.lower().startswith('toc ') and name.lower() != 'toc heading':
            lvl = int(name.split()[-1]) if name.split()[-1].isdigit() else 1
            pf = p.paragraph_format
            pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
            pf.left_indent = Cm(0.6 * (lvl - 1))
            pf.first_line_indent = Cm(0)
            pf.line_spacing = 1.0
            pf.space_before = Pt(0)
            pf.space_after = Pt(0)
            for r in p.runs:
                r.font.name = 'Times New Roman'
                r.font.size = Pt(12)
                r.font.color.rgb = RGBColor(0, 0, 0)


def main():
    doc = Document(DOCX)
    configure_toc_styles(doc)
    format_toc_paragraphs(doc)
    for p in doc.paragraphs:
        italicize_paragraph(p)
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    italicize_paragraph(p)
    doc.save(DOCX)
    print('Finalized:', DOCX)


if __name__ == '__main__':
    main()
