# -*- coding: utf-8 -*-
import asyncio
import os
import sys
import re
import copy

ROOT = r'C:\Users\endsk\node-lab1'
COURSE = os.path.join(ROOT, 'coursework')
IMG = os.path.join(COURSE, 'images')
DOCX = os.path.join(ROOT, 'Курсовая_работа_ИТиВП_Гаркович_320601.docx')
WORD_MCP = r'C:\Users\endsk\AppData\Local\Temp\kilo\word-mcp-live'
if WORD_MCP not in sys.path:
    sys.path.insert(0, WORD_MCP)
sys.path.insert(0, COURSE)

import doc_text as T

from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

from word_document_server.tools import document_tools, content_tools, layout_tools

ALIGN = {
    'left': WD_ALIGN_PARAGRAPH.LEFT,
    'center': WD_ALIGN_PARAGRAPH.CENTER,
    'right': WD_ALIGN_PARAGRAPH.RIGHT,
    'justify': WD_ALIGN_PARAGRAPH.JUSTIFY,
}
TEXT_WIDTH_CM = 16.5

# Новая нумерация источников (алфавитный порядок по требованиям чеклиста)
CITE_MAP = {
    1: 1, 2: 3, 3: 2, 4: 4,
    5: 14, 6: 11, 7: 7, 8: 16, 9: 13, 10: 17, 11: 9, 12: 12, 13: 8,
    14: 18, 15: 6, 16: 10, 17: 5, 18: 15, 19: 19,
}


def typo(text):
    if not isinstance(text, str):
        return text
    text = re.sub(r'(\d) (см|мм|пт|%|BYN|px|ГБ|МБ|мин|с)\b', '\\1\u00A0\\2', text)
    return text


def map_citations(text):
    if not isinstance(text, str):
        return text

    def repl(m):
        nums = [int(x) for x in re.findall(r'\d+', m.group(1))]
        mapped = sorted(CITE_MAP.get(n, n) for n in nums)
        return '[' + ', '.join(str(n) for n in mapped) + ']'

    return re.sub(r'\[([0-9,\s]+)\]', repl, text)


def prepare(text, style=None):
    if style in ('Listing', 'ListingSmall'):
        return text
    text = typo(text)
    if style != 'RefEntry':
        text = map_citations(text)
    return text


def run(coro):
    return asyncio.run(coro)


def add_p(text, style=None):
    result = run(content_tools.add_paragraph(DOCX, prepare(text, style), style=style))
    if isinstance(result, str) and result.lower().startswith('failed'):
        raise RuntimeError(f'add_paragraph failed for {style}: {result}')
    return result


def add_blank():
    return add_p('', 'Blank')


def add_h1(text, blank=True):
    add_p(text, 'Heading 1')
    if blank:
        add_blank()


def add_h2(text, blank=True):
    add_p(text, 'Heading 2')
    if blank:
        add_blank()


def add_h3(text):
    add_p(text, 'Heading 3')


def add_picture(image_name, caption, width_in=6.3, caption_style='FigureCaption'):
    add_blank()
    result = run(content_tools.add_picture(DOCX, os.path.join(IMG, image_name), width=width_in))
    if isinstance(result, str) and result.lower().startswith('failed'):
        raise RuntimeError(result)
    add_p(caption, caption_style)
    add_blank()


TABLE_META = []


def add_table_block(caption, data, widths, aligns):
    add_blank()
    add_p(caption, 'TableCaption')
    rows = [[prepare(cell, None) for cell in row] for row in data]
    result = run(content_tools.add_table(DOCX, len(rows), len(rows[0]), rows))
    if isinstance(result, str) and result.lower().startswith('failed'):
        raise RuntimeError(result)
    TABLE_META.append({'widths': widths, 'aligns': aligns})
    add_blank()


def add_listing(caption, code, style='Listing'):
    add_blank()
    add_p(caption, 'ListingCaption')
    add_p(code.rstrip('\n'), style)
    add_blank()


def read_text(rel):
    return open(os.path.join(ROOT, rel), encoding='utf-8').read()


def read_lines(rel):
    return read_text(rel).splitlines()


def slice_between_text(rel, start_marker, end_marker):
    lines = read_lines(rel)
    start = next(i for i, line in enumerate(lines) if start_marker in line)
    end = next(i for i, line in enumerate(lines[start + 1:], start + 1) if end_marker in line)
    return '\n'.join(lines[start:end]).rstrip()


# ---------------------------------------------------------------------------
def set_style_font(style, name='Times New Roman', size=14, bold=None, italic=None):
    style.font.name = name
    style.font.size = Pt(size)
    if bold is not None:
        style.font.bold = bold
    if italic is not None:
        style.font.italic = italic
    style.font.color.rgb = RGBColor(0, 0, 0)
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is None:
        rfonts = OxmlElement('w:rFonts')
        rpr.append(rfonts)
    for attr in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
        rfonts.set(qn(attr), name)


def get_or_create_style(doc, name, base='Normal'):
    try:
        return doc.styles[name]
    except KeyError:
        style = doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        style.base_style = doc.styles[base]
        return style


def configure_styles(doc):
    normal = doc.styles['Normal']
    set_style_font(normal, size=14)
    pf = normal.paragraph_format
    pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pf.first_line_indent = Cm(1.25)
    pf.left_indent = Cm(0)
    pf.line_spacing = 1.15
    pf.space_before = Pt(0)
    pf.space_after = Pt(0)

    for name, size, indent in [('Heading 1', 16, 1.25), ('Heading 2', 14, 1.25), ('Heading 3', 14, 1.25)]:
        st = doc.styles[name]
        set_style_font(st, size=size, bold=True)
        p = st.paragraph_format
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.left_indent = Cm(indent)
        p.first_line_indent = Cm(0)
        p.line_spacing = 1.0
        p.space_before = Pt(0)
        p.space_after = Pt(0)
        p.keep_with_next = True

    def para_style(name, size=14, bold=False, align='left', first=0.0, left=0.0, line=1.15, keep=False, base='Normal'):
        st = get_or_create_style(doc, name, base)
        set_style_font(st, size=size, bold=bold)
        p = st.paragraph_format
        p.alignment = ALIGN[align]
        p.first_line_indent = Cm(first)
        p.left_indent = Cm(left)
        p.line_spacing = line
        p.space_before = Pt(0)
        p.space_after = Pt(0)
        p.keep_with_next = keep
        return st

    para_style('Blank', size=14, align='left', line=1.15)
    para_style('PartHeading', size=16, bold=True, align='center', line=1.0, keep=True)
    para_style('ListEntry', size=14, align='left', line=1.15)
    para_style('FigureCaption', size=14, align='center', line=1.0)
    para_style('TableCaption', size=14, align='left', line=1.0, keep=True)
    para_style('ListingCaption', size=14, align='left', line=1.0, keep=True)
    st = para_style('Listing', size=9, align='left', line=1.0)
    st.font.name = 'Courier New'
    rpr = st.element.get_or_add_rPr(); rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is not None:
        for attr in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
            rfonts.set(qn(attr), 'Courier New')
    st = para_style('ListingSmall', size=8, align='left', line=1.0)
    st.font.name = 'Courier New'
    rpr = st.element.get_or_add_rPr(); rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is not None:
        for attr in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
            rfonts.set(qn(attr), 'Courier New')
    para_style('RefEntry', size=14, align='left', first=1.25, line=1.0)
    para_style('AppendixSub', size=14, bold=True, align='left', line=1.0, keep=True)
    para_style('AppendixCenter', size=14, bold=True, align='center', line=1.0)

    # Титульный лист
    para_style('TitleCenter', size=14, align='center', line=1.0)
    para_style('TitleUniv', size=14, bold=True, align='center', line=1.0)
    para_style('TitleLeft', size=14, align='left', line=1.0)
    para_style('TitleBig', size=16, bold=True, align='center', line=1.0)
    para_style('TitleTopic', size=16, bold=True, align='center', line=1.15)
    para_style('TitleCode', size=14, align='center', line=1.0)
    sign = para_style('TitleSign', size=14, align='left', line=1.0)
    sign.paragraph_format.tab_stops.add_tab_stop(Cm(TEXT_WIDTH_CM), WD_TAB_ALIGNMENT.RIGHT)

    # Задание
    para_style('TaskCenter', size=14, align='center', line=1.0)
    para_style('TaskCenterBold', size=14, bold=True, align='center', line=1.0)
    para_style('TaskHeading', size=16, bold=True, align='center', line=1.0)
    para_style('TaskApprove', size=14, align='left', left=10.0, line=1.0)
    para_style('TaskLeft', size=14, align='left', line=1.0)
    para_style('TaskJust', size=14, align='justify', line=1.0)
    para_style('TaskStudent', size=14, align='left', first=1.25, line=1.0)
    para_style('TaskBold', size=14, bold=True, align='left', line=1.0)

    # Стили оглавления
    for lvl in (1, 2, 3):
        for name in (f'toc {lvl}', f'TOC {lvl}'):
            st = get_or_create_style(doc, name, 'Normal')
            set_style_font(st, size=12, bold=False)
            p = st.paragraph_format
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.left_indent = Cm(0.6 * (lvl - 1))
            p.first_line_indent = Cm(0)
            p.line_spacing = 1.0
            p.space_before = Pt(0)
            p.space_after = Pt(0)
            p.tab_stops.add_tab_stop(Cm(TEXT_WIDTH_CM), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)


def setup_document():
    if os.path.exists(DOCX):
        os.remove(DOCX)
    run(document_tools.create_document(DOCX, title='Сервис для создания и распространения лотерейных билетов (рандомизатор)', author='А.Н. Гаркович'))
    run(layout_tools.set_page_layout(
        DOCX,
        section_index=0,
        orientation='portrait',
        page_width_inches=210 / 25.4,
        page_height_inches=297 / 25.4,
        margin_top_inches=20 / 25.4,
        margin_bottom_inches=20 / 25.4,
        margin_left_inches=30 / 25.4,
        margin_right_inches=15 / 25.4,
    ))
    doc = Document(DOCX)
    configure_styles(doc)
    doc.save(DOCX)


def build_title_page():
    add_p(T.TITLE['ministry'], 'TitleCenter')
    add_blank()
    add_p(T.TITLE['institution'], 'TitleCenter')
    for line in T.TITLE['university']:
        add_p(line, 'TitleUniv')
    add_blank()
    add_p(T.TITLE['faculty'], 'TitleLeft')
    add_blank()
    add_p(T.TITLE['department'], 'TitleLeft')
    add_blank(); add_blank(); add_blank(); add_blank()
    add_p(T.TITLE['doc_type'], 'TitleBig')
    add_p(T.TITLE['doc_kind'], 'TitleCenter')
    add_p(T.TITLE['discipline'], 'TitleCenter')
    add_p(T.TITLE['topic_lead'], 'TitleCenter')
    add_blank()
    for line in T.TITLE['topic']:
        add_p(line, 'TitleTopic')
    add_blank()
    add_p(T.TITLE['cipher'], 'TitleCode')
    add_blank(); add_blank(); add_blank(); add_blank(); add_blank()
    add_p(T.TITLE['student_label'], 'TitleLeft')
    add_p(T.TITLE['student_line'] + '\t' + T.TITLE['student_name'], 'TitleSign')
    add_blank()
    add_p(T.TITLE['supervisor_label'], 'TitleLeft')
    add_p(T.TITLE['supervisor_line'] + '\t' + T.TITLE['supervisor_name'], 'TitleSign')
    add_blank(); add_blank(); add_blank(); add_blank(); add_blank()
    add_p(T.TITLE['city'], 'TitleCenter')


def build_task_page():
    add_p(T.TASK['university'], 'TaskCenter')
    add_p(T.TASK['university2'], 'TaskCenter')
    add_blank()
    add_p(T.TASK['faculty'], 'TaskCenter')
    add_blank()
    for line in T.TASK['approve']:
        add_p(line, 'TaskApprove')
    add_blank()
    add_p(T.TASK['title'], 'TaskHeading')
    add_p(T.TASK['subtitle'], 'TaskCenter')
    add_blank()
    add_p(T.TASK['student'], 'TaskStudent')
    for item in T.TASK['items']:
        add_p(item, 'TaskJust')
    add_blank()
    add_p(T.TASK['schedule_title'], 'TaskBold')
    for line in T.TASK['schedule']:
        add_p(line, 'TaskLeft')
    add_blank()
    for line in T.TASK['signs']:
        add_p(line, 'TaskLeft')


def build_main_content():
    add_p('СОДЕРЖАНИЕ', 'PartHeading')
    add_p('@@TOC@@', None)

    add_h1('ПЕРЕЧЕНЬ УСЛОВНЫХ ОБОЗНАЧЕНИЙ, СОКРАЩЕНИЙ И ТЕРМИНОВ')
    for item in T.ABBREVIATIONS:
        add_p(item, 'ListEntry')

    add_h1('ВВЕДЕНИЕ')
    for p in T.INTRO:
        add_p(p)

    add_h1(T.CH1_TITLE)
    add_h2('1.1 Анализ предметной области и формулировка требований')
    for p in T.CH1_1:
        add_p(p)
    add_table_block(T.TABLE_1_1_CAPTION, T.TABLE_1_1, [4.2, 5.0, 7.3], ['left', 'left', 'left'])
    add_h2('1.2 Проектирование архитектуры приложения')
    for p in T.CH1_2:
        add_p(p)
    add_picture(T.FIG_1_1[0], T.FIG_1_1[1], width_in=4.2)
    for p in T.CH1_2_AFTER_FIG1:
        add_p(p)
    add_picture(T.FIG_1_2[0], T.FIG_1_2[1], width_in=4.9)
    for p in T.CH1_2_AFTER_FIG2:
        add_p(p)
    add_table_block(T.TABLE_1_2_CAPTION, T.TABLE_1_2, [1.6, 3.2, 4.2, 7.5], ['center', 'left', 'left', 'left'])
    for p in T.CH1_2_AFTER_TABLE:
        add_p(p)
    add_h2('1.3 Проектирование структуры данных')
    for p in T.CH1_3:
        add_p(p)
    add_picture(T.FIG_1_3[0], T.FIG_1_3[1], width_in=4.0)
    for p in T.CH1_3_AFTER_FIG:
        add_p(p)
    add_table_block(T.TABLE_1_3_CAPTION, T.TABLE_1_3, [2.5, 3.8, 10.2], ['left', 'left', 'left'])
    for p in T.CH1_3_AFTER_TABLE:
        add_p(p)

    add_h1(T.CH2_TITLE)
    add_h2('2.1 Выбор и обоснование технологического стека')
    for p in T.CH2_1:
        add_p(p)
    add_table_block(T.TABLE_2_1_CAPTION, T.TABLE_2_1, [3.0, 3.6, 3.6, 6.3], ['left', 'left', 'left', 'left'])
    for p in T.CH2_1_AFTER_TABLE:
        add_p(p)

    add_h2('2.2 Реализация серверной части (Backend)')
    add_h3('2.2.1 Структура проекта и настройка')
    for p in T.CH2_2_INTRO:
        add_p(p)
    for p in T.CH2_2_1_AFTER_LISTING:
        add_p(p)

    add_h3('2.2.2 Модели данных и работа с БД')
    for p in T.CH2_2_2:
        add_p(p)
    ticket_model_code = slice_between_text('models/ticket.js', 'Ticket.init({', 'paymentStatus:') + '\n    // ...\n  }, {\n    sequelize,\n    modelName: \'Ticket\',\n    tableName: \'Tickets\'\n  });'
    add_listing('Листинг 2.1 – Фрагмент модели Ticket', ticket_model_code)
    for p in T.CH2_2_2_AFTER:
        add_p(p)

    add_h3('2.2.3 Реализация REST API')
    for p in T.CH2_2_3:
        add_p(p)
    add_listing('Листинг 2.2 – Создание билета в контроллере', slice_between_text('controllers/ticketsController.js', 'async function createTicket', 'async function purchaseTickets'))
    for p in T.CH2_2_3_AFTER:
        add_p(p)

    add_h3('2.2.4 Аутентификация и авторизация')
    for p in T.CH2_2_4:
        add_p(p)
    add_picture(T.FIG_2_1[0], T.FIG_2_1[1], width_in=5.0)
    add_listing('Листинг 2.3 – Middleware проверки JWT', read_text('middleware/auth.js'))

    add_h3('2.2.5 Обработка ошибок и безопасность')
    for p in T.CH2_2_5:
        add_p(p)

    add_h3('2.2.6 Дополнительная функция экспорта билетов в CSV')
    for p in T.CH2_2_6:
        add_p(p)
    export_code = slice_between_text('controllers/ticketsController.js', 'async function exportTickets', 'const statusLabels') + '\n  // ...\n' + slice_between_text('controllers/ticketsController.js', 'const rows = tickets.map', 'module.exports = {')
    add_listing('Листинг 2.4 – Функция экспорта билетов в CSV', export_code)

    add_h2('2.3 Реализация клиентской части (Frontend)')
    add_h3('2.3.1 Структура React-приложения')
    for p in T.CH2_3_1:
        add_p(p)
    add_h3('2.3.2 Маршрутизация')
    for p in T.CH2_3_2:
        add_p(p)
    app_code = slice_between_text('client/src/App.jsx', 'function ProtectedRoute', 'export default function App()') + '\n// ...\n' + slice_between_text('client/src/App.jsx', '<BrowserRouter>', '</BrowserRouter>') + '\n    </BrowserRouter>'
    add_listing('Листинг 2.5 – Маршрутизация и защищённые маршруты в App.jsx', app_code)
    add_h3('2.3.3 Ключевые компоненты и состояние')
    for p in T.CH2_3_3:
        add_p(p)
    add_h3('2.3.4 Взаимодействие с сервером')
    for p in T.CH2_3_4:
        add_p(p)
    add_h3('2.3.5 Адаптивный интерфейс')
    for p in T.CH2_3_5:
        add_p(p)

    add_h2('2.4 Интеграция, сборка и развёртывание')
    add_h3('2.4.1 Интеграция frontend и backend')
    for p in T.CH2_4_1:
        add_p(p)
    add_h3('2.4.2 Контейнеризация с Docker')
    for p in T.CH2_4_2:
        add_p(p)
    add_listing('Листинг 2.6 – Dockerfile серверной части', read_text('Dockerfile'))
    add_h3('2.4.3 Деплой')
    for p in T.CH2_4_3:
        add_p(p)
    add_h3('2.4.4 Тестирование')
    for p in T.CH2_4_4:
        add_p(p)

    add_h1(T.CH3_TITLE)
    add_h2('3.1 Руководство пользователя')
    for p in T.CH3_1:
        add_p(p)
    add_listing('Листинг 3.1 – Команды запуска приложения', T.LISTING_3_1)
    for p in T.CH3_1_SCENARIOS:
        add_p(p)
    add_picture(T.FIG_3_1[0], T.FIG_3_1[1], width_in=5.4)
    for p in T.CH3_1_SCENARIOS_2:
        add_p(p)
    add_picture(T.FIG_3_2[0], T.FIG_3_2[1], width_in=5.4)
    for p in T.CH3_1_SCENARIOS_3:
        add_p(p)
    add_picture(T.FIG_3_3[0], T.FIG_3_3[1], width_in=5.4)
    for p in T.CH3_1_SCENARIOS_4:
        add_p(p)
    add_picture(T.FIG_3_4[0], T.FIG_3_4[1], width_in=5.4)

    add_h2('3.2 Контрольные примеры и тестирование')
    for p in T.CH3_2:
        add_p(p)
    add_table_block(T.TABLE_3_1_CAPTION, T.TABLE_3_1, [2.8, 3.0, 4.0, 4.0, 2.7], ['left', 'left', 'left', 'left', 'center'])
    for p in T.CH3_2_AFTER:
        add_p(p)

    add_h1('ЗАКЛЮЧЕНИЕ')
    for p in T.CONCLUSION:
        add_p(p)

    add_h1('СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ')
    for idx, item in enumerate(T.REFERENCES, 1):
        add_p(f'[{idx}] {item}', 'RefEntry')

    # Приложение А
    add_p('ПРИЛОЖЕНИЕ А', 'Heading 1')
    add_p('(обязательное)', 'AppendixCenter')
    add_p('Основные листинги кода', 'AppendixCenter')
    add_blank()
    add_p('В приложении приведены ключевые модули курсовой работы. Полный листинг проекта доступен в Git-репозитории; стили и служебные файлы блокировки зависимостей не включены из-за ограничения объёма.')
    appendix_files = [
        ('utils/ticket.js', 'utils/ticket.js'),
        ('controllers/ticketsController.js', 'controllers/ticketsController.js'),
        ('middleware/auth.js', 'middleware/auth.js'),
        ('client/src/context/AuthContext.jsx', 'client/src/context/AuthContext.jsx'),
    ]
    for i, (rel_path, title) in enumerate(appendix_files, 1):
        add_p(f'Листинг А.{i} – {title}', 'ListingCaption')
        add_p(read_text(rel_path).rstrip('\n'), 'ListingSmall')

    # Приложение Б
    add_p('ПРИЛОЖЕНИЕ Б', 'Heading 1')
    add_p('(обязательное)', 'AppendixCenter')
    add_p('Исходные данные для тестирования', 'AppendixCenter')
    add_blank()
    for p in T.APPENDIX_B_INTRO:
        add_p(p)
    add_table_block(T.TABLE_B_1_CAPTION, T.TABLE_B_1, [4.0, 6.5, 6.0], ['left', 'left', 'left'])
    for p in T.APPENDIX_B_SEED:
        add_p(p)
    add_listing(T.APPENDIX_B_CAPTION, T.APPENDIX_B_JSON, style='ListingSmall')
    for p in T.APPENDIX_B_EDGE_INTRO:
        add_p(p)
    add_table_block(T.TABLE_B_2_CAPTION, T.TABLE_B_2, [4.2, 5.3, 7.0], ['left', 'left', 'left'])

    # Приложение В
    add_p('ПРИЛОЖЕНИЕ В', 'Heading 1')
    add_p('(обязательное)', 'AppendixCenter')
    add_p('Полные скриншоты экранов приложения', 'AppendixCenter')
    add_blank()
    add_p('Ниже приведены скриншоты всех основных экранов приложения, полученные в браузере Microsoft Edge при разрешении 1280 на 720 пикселей.')
    screenshots = [
        ('01_login.png', 'Рисунок В.1 – Экран входа'),
        ('02_register.png', 'Рисунок В.2 – Форма регистрации'),
        ('03_tickets_user.png', 'Рисунок В.3 – Список билетов пользователя'),
        ('04_ticket_edit.png', 'Рисунок В.4 – Редактирование билета'),
        ('05_checkout_modal.png', 'Рисунок В.5 – Оформление покупки'),
        ('06_payment_pending.png', 'Рисунок В.6 – Оплата билета'),
        ('07_payment_success.png', 'Рисунок В.7 – Подтверждение оплаты'),
        ('08_tickets_after_pay.png', 'Рисунок В.8 – Билеты после оплаты'),
        ('09_admin_panel.png', 'Рисунок В.9 – Панель администратора'),
        ('10_chat_admin_poll.png', 'Рисунок В.10 – Чат администратора'),
        ('11_chat_user_poll.png', 'Рисунок В.11 – Чат пользователя'),
        ('12_chat_user_voted.png', 'Рисунок В.12 – Результат голосования'),
    ]
    for img, cap in screenshots:
        add_blank()
        result = run(content_tools.add_picture(DOCX, os.path.join(IMG, img), width=4.0))
        if isinstance(result, str) and result.lower().startswith('failed'):
            raise RuntimeError(result)
        add_p(cap, 'FigureCaption')

    # Приложение Г
    add_p('ПРИЛОЖЕНИЕ Г', 'Heading 1')
    add_p('(справочное)', 'AppendixCenter')
    add_p('Рекомендации по выбору бесплатных сервисов', 'AppendixCenter')
    add_blank()
    for p in T.APPENDIX_G:
        add_p(p)
    for title, paragraphs in T.APPENDIX_G_SECTIONS:
        add_p(title, 'AppendixSub')
        for p in paragraphs:
            add_p(p)


def set_cell_margins(cell, top=30, start=70, bottom=30, end=70):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = tcPr.find(qn('w:tcMar'))
    if tcMar is None:
        tcMar = OxmlElement('w:tcMar')
        tcPr.append(tcMar)
    for tag, val in (('top', top), ('start', start), ('bottom', bottom), ('end', end)):
        node = tcMar.find(qn(f'w:{tag}'))
        if node is None:
            node = OxmlElement(f'w:{tag}')
            tcMar.append(node)
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')


def set_table_borders(table):
    tblPr = table._tbl.tblPr
    borders = tblPr.find(qn('w:tblBorders'))
    if borders is None:
        borders = OxmlElement('w:tblBorders')
        tblPr.append(borders)
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        el = borders.find(qn(f'w:{edge}'))
        if el is None:
            el = OxmlElement(f'w:{edge}')
            borders.append(el)
        el.set(qn('w:val'), 'single')
        el.set(qn('w:sz'), '4')
        el.set(qn('w:space'), '0')
        el.set(qn('w:color'), '000000')


def format_table(table, meta):
    table.style = 'Table Grid'
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    widths = meta['widths']
    aligns = meta['aligns']
    for row_idx, row in enumerate(table.rows):
        trPr = row._tr.get_or_add_trPr()
        trPr.append(OxmlElement('w:cantSplit'))
        if row_idx == 0:
            trPr.append(OxmlElement('w:tblHeader'))
        for col_idx, cell in enumerate(row.cells):
            cell.width = Cm(widths[col_idx])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell)
            for p in cell.paragraphs:
                pf = p.paragraph_format
                pf.alignment = ALIGN['center'] if row_idx == 0 else ALIGN[aligns[col_idx]]
                pf.first_line_indent = Cm(0)
                pf.left_indent = Cm(0)
                pf.space_before = Pt(0)
                pf.space_after = Pt(0)
                pf.line_spacing = 1.0
                pf.keep_with_next = False
                for r in p.runs:
                    r.font.name = 'Times New Roman'
                    r.font.size = Pt(12)
                    r.font.bold = (row_idx == 0) or r.font.bold
                    r.font.color.rgb = RGBColor(0, 0, 0)
                    rpr = r._element.get_or_add_rPr()
                    rfonts = rpr.find(qn('w:rFonts'))
                    if rfonts is None:
                        rfonts = OxmlElement('w:rFonts')
                        rpr.append(rfonts)
                    for attr in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
                        rfonts.set(qn(attr), 'Times New Roman')
    tblPr = table._tbl.tblPr
    tblW = tblPr.find(qn('w:tblW'))
    if tblW is None:
        tblW = OxmlElement('w:tblW')
        tblPr.append(tblW)
    tblW.set(qn('w:w'), str(int(TEXT_WIDTH_CM / 2.54 * 1440)))
    tblW.set(qn('w:type'), 'dxa')
    layout = OxmlElement('w:tblLayout')
    layout.set(qn('w:type'), 'fixed')
    tblPr.append(layout)


def replace_toc_placeholder(doc):
    for p in doc.paragraphs:
        if p.text.strip() == '@@TOC@@':
            for r in list(p.runs):
                r._r.getparent().remove(r._r)
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.left_indent = Cm(0)
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT

            def add_field_run(tag, text=None, attr=None):
                r = p.add_run()
                el = OxmlElement(tag)
                if attr:
                    el.set(qn('w:fldCharType'), attr)
                if text is not None:
                    el.set(qn('xml:space'), 'preserve')
                    el.text = text
                r._r.append(el)

            add_field_run('w:fldChar', attr='begin')
            add_field_run('w:instrText', text=' TOC \\o "1-3" \\h \\z \\u ')
            add_field_run('w:fldChar', attr='separate')
            p.add_run('Для обновления оглавления нажмите F9')
            add_field_run('w:fldChar', attr='end')
            return True
    return False


def postprocess():
    doc = Document(DOCX)
    for sec in doc.sections:
        sec.header_distance = Cm(1.0)
        sec.footer_distance = Cm(1.0)
    if len(doc.sections) > 1:
        footer = doc.sections[1].footer
        footer.is_linked_to_previous = False
        for p in footer.paragraphs:
            p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
            pf = p.paragraph_format
            pf.first_line_indent = Cm(0)
            pf.left_indent = Cm(0)
            pf.space_before = Pt(0)
            pf.space_after = Pt(0)
            for r in p.runs:
                r.font.name = 'Times New Roman'
                r.font.size = Pt(14)

    for p in doc.paragraphs:
        style_name = p.style.name if p.style is not None else ''
        txt = p.text.strip()
        pf = p.paragraph_format
        pf.space_before = Pt(0)
        pf.space_after = Pt(0)
        if style_name == 'Heading 1':
            if txt[:1].isdigit():
                p.alignment = WD_ALIGN_PARAGRAPH.LEFT
                pf.left_indent = Cm(1.25)
                pf.first_line_indent = Cm(0)
                pf.page_break_before = True
            else:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                pf.left_indent = Cm(0)
                pf.first_line_indent = Cm(0)
                if txt == 'ПЕРЕЧЕНЬ УСЛОВНЫХ ОБОЗНАЧЕНИЙ, СОКРАЩЕНИЙ И ТЕРМИНОВ' or txt in ('ВВЕДЕНИЕ', 'ЗАКЛЮЧЕНИЕ', 'СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ') or txt.startswith('ПРИЛОЖЕНИЕ'):
                    pf.page_break_before = True
        elif style_name == 'TaskHeading':
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        if style_name == 'TaskCenter' and txt == T.TASK['university']:
            pf.page_break_before = True
        elif style_name == 'PartHeading':
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            pf.left_indent = Cm(0)
            pf.first_line_indent = Cm(0)
        elif style_name in ('Listing', 'ListingSmall'):
            for t in p._p.iter(qn('w:t')):
                t.set(qn('xml:space'), 'preserve')
        if p._p.xpath('.//w:drawing'):
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            pf.left_indent = Cm(0)
            pf.first_line_indent = Cm(0)
            pf.space_before = Pt(0)
            pf.space_after = Pt(0)
            pf.keep_with_next = True
        if style_name.startswith('Heading') or style_name in ('PartHeading', 'AppendixCenter', 'AppendixSub'):
            for r in p.runs:
                r.font.color.rgb = RGBColor(0, 0, 0)

    replace_toc_placeholder(doc)

    for idx, table in enumerate(doc.tables):
        if idx < len(TABLE_META):
            format_table(table, TABLE_META[idx])

    doc.save(DOCX)


def main():
    setup_document()
    build_title_page()
    build_task_page()
    run(layout_tools.add_section_break(DOCX, 'new_page'))
    build_main_content()
    run(layout_tools.add_page_numbers(DOCX, section_index=1, position='footer', alignment='right'))
    postprocess()
    print('DOCX built:', DOCX)


if __name__ == '__main__':
    main()
