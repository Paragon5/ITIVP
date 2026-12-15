# -*- coding: utf-8 -*-
import os
import re
import copy
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = r'C:\Users\endsk\node-lab1'
SRC = os.path.join(ROOT, 'ИТИВП_7 — копия.docx')
OUT = os.path.join(ROOT, 'Отчет_ЛР8_Гаркович.docx')
IMG_DOCKER = os.path.join(ROOT, 'coursework', 'images', 'lab8_docker_ps.png')
IMG_APP = os.path.join(ROOT, 'coursework', 'images', '03_tickets_user.png')


def read_text(rel):
    return open(os.path.join(ROOT, rel), encoding='utf-8').read().strip('\n')


def set_run_font(run, name='Times New Roman', size=14, bold=None, italic=None):
    run.font.name = name
    run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is None:
        rfonts = OxmlElement('w:rFonts')
        rpr.append(rfonts)
    for attr in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
        rfonts.set(qn(attr), name)


def main():
    doc = Document(SRC)

    # --- Титульный лист ---
    for p in doc.paragraphs[:40]:
        if 'по лабораторной работе №7' in p.text:
            for r in p.runs:
                if '7' in r.text:
                    r.text = r.text.replace('7', '8')
        if 'Реализация реального времени с WebSocket' in p.text:
            if p.runs:
                first = p.runs[0]
                first.text = '«Контейнеризация приложения с Docker»'
                for r in p.runs[1:]:
                    r.text = ''

    # Удаляем прежнее содержимое после титульного листа, сохраняя sectPr
    body = doc.element.body
    children = list(body)
    idx = None
    for i, el in enumerate(children):
        if el.tag == qn('w:p') and 'Минск 2026' in ''.join(el.itertext()):
            idx = i
    if idx is None:
        raise RuntimeError('Не найден конец титульного листа')
    for el in children[idx + 1:]:
        if el.tag == qn('w:sectPr'):
            continue
        body.remove(el)

    # Стиль для листингов кода
    try:
        code_style = doc.styles['CodeBlock']
    except KeyError:
        code_style = doc.styles.add_style('CodeBlock', WD_STYLE_TYPE.PARAGRAPH)
        code_style.base_style = doc.styles['Normal']
    code_style.font.name = 'Courier New'
    code_style.font.size = Pt(9.5)
    code_style.font.color.rgb = RGBColor(0, 0, 0)
    rpr = code_style.element.get_or_add_rPr()
    rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is None:
        rfonts = OxmlElement('w:rFonts')
        rpr.append(rfonts)
    for attr in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
        rfonts.set(qn(attr), 'Courier New')
    pf = code_style.paragraph_format
    pf.first_line_indent = Cm(0)
    pf.left_indent = Cm(0)
    pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pf.line_spacing = 1.0
    pf.space_before = Pt(0)
    pf.space_after = Pt(0)

    def add_body(text):
        p = doc.add_paragraph(text, style='No Spacing')
        return p

    def add_h1(text):
        p = doc.add_paragraph(text, style='Heading 1')
        p.paragraph_format.page_break_before = True
        return p

    def add_h2(text):
        return doc.add_paragraph(text, style='Heading 2')

    def add_blank():
        return doc.add_paragraph('', style='No Spacing')

    def add_caption(text):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(text)
        set_run_font(r, 'Times New Roman', 14)
        return p

    def add_listing(caption_text, code):
        add_caption(caption_text)
        p = doc.add_paragraph(code.strip('\n'), style='CodeBlock')
        for t in p._p.iter(qn('w:t')):
            t.set(qn('xml:space'), 'preserve')
        add_blank()

    def add_figure(path, caption_text, width_cm=15.5):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run()
        run.add_picture(path, width=Cm(width_cm))
        add_caption(caption_text)

    def add_toc_field(paragraph):
        def field_run(tag, text=None, attr=None):
            r = paragraph.add_run()
            el = OxmlElement(tag)
            if attr:
                el.set(qn('w:fldCharType'), attr)
            if text is not None:
                el.set(qn('xml:space'), 'preserve')
                el.text = text
            r._r.append(el)
        field_run('w:fldChar', attr='begin')
        field_run('w:instrText', text=' TOC \\o "1-2" \\h \\z \\u ')
        field_run('w:fldChar', attr='separate')
        paragraph.add_run('Для обновления оглавления нажмите F9')
        field_run('w:fldChar', attr='end')

    # --- СОДЕРЖАНИЕ ---
    toc_title = doc.add_paragraph()
    toc_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    toc_title.paragraph_format.page_break_before = True
    r = toc_title.add_run('СОДЕРЖАНИЕ')
    set_run_font(r, 'Times New Roman', 14, bold=True)
    toc_p = doc.add_paragraph()
    add_toc_field(toc_p)

    # --- 1 ЦЕЛЬ РАБОТЫ ---
    add_h1('1 ЦЕЛЬ РАБОТЫ')
    add_blank()
    add_body('Освоение технологии контейнеризации Docker: создание Dockerfile для backend и frontend, сборка образов, запуск контейнеров, настройка многоконтейнерного приложения с помощью Docker Compose для упаковки и развёртывания курсового проекта «Сервис для создания и распространения лотерейных билетов (рандомизатор)».')

    # --- 2 ТЕОРИЯ ---
    add_h1('2 КРАТКИЕ ТЕОРЕТИЧЕСКИЕ СВЕДЕНИЯ')
    add_blank()
    add_body('Docker представляет собой платформу контейнеризации, позволяющую упаковать приложение вместе со всеми его зависимостями в изолированную среду и запускать её одинаково на любом компьютере с установленным Docker. Docker-образ является неизменяемым многослойным шаблоном файловой системы и настроек, а Docker-контейнер представляет собой запущенный экземпляр образа, имеющий собственный процесс, сетевой интерфейс и тонкий записываемый слой поверх слоёв образа. Контейнеры используют ядро операционной системы хоста, поэтому значительно легче и быстрее виртуальных машин.')
    add_body('Dockerfile описывает процесс сборки образа последовательностью инструкций. Инструкция FROM задаёт базовый образ, WORKDIR задаёт рабочий каталог, COPY копирует файлы и каталоги, RUN выполняет команды при сборке, EXPOSE объявляет порт, а CMD определяет команду запуска контейнера по умолчанию. Для React-приложения применяется многоэтапная сборка: на первом этапе Node.js собирает статические файлы, а на втором только собранный каталог dist копируется в лёгкий образ Nginx с помощью инструкции COPY --from=builder. Это уменьшает итоговый размер образа и исключает из него исходный код и зависимости сборки.')
    add_body('Docker Compose позволяет описать несколько взаимосвязанных сервисов в одном файле docker-compose.yml и управлять ими одной командой. Сервисы, подключённые к одной пользовательской сети, обращаются друг к другу по имени сервиса через встроенный DNS Docker. Для сохранения данных базы данных используются тома, размещаемые вне записываемого слоя контейнера, а для управления порядком запуска и контроля работоспособности применяются depends_on и healthcheck. Переменные окружения задаются через файл .env или директиву env_file.')
    add_body('В условиях ограничений доступа к Docker Hub в Республике Беларусь используются публичные зеркала, например mirror.gcr.io и dockerhub.timeweb.cloud, подключаемые через параметр registry-mirrors в файле /etc/docker/daemon.json, либо альтернативные реестры, такие как registry.gitlab.com. В выполненной работе образы node:18-alpine, postgres:15-alpine и nginx:alpine уже присутствовали в локальном кэше Docker Desktop, поэтому дополнительная загрузка из Docker Hub не требовалась; при переносе проекта на другую машину рекомендуется заранее настроить зеркало или использовать GitLab Container Registry.')

    # --- 3 ХОД РАБОТЫ ---
    add_h1('3 ХОД РАБОТЫ')
    add_blank()
    add_body('Контейнеризуемое веб-приложение состоит из трёх частей: серверного приложения Node.js и Express с ORM Sequelize и базой данных PostgreSQL, клиентского одностраничного приложения React со сборщиком Vite и обратного прокси Nginx. Конфигурация базы данных берётся из переменной DATABASE_URL, задаваемой в файле .env, а сервер использует порт 3000. Для уменьшения размера образов в проект добавлены файлы .dockerignore, исключающие из контекста сборки каталог node_modules, файл .env, каталог .git, логи и другие служебные файлы.')

    add_body('Для серверной части создан одноэтапный Dockerfile на базе образа node:18-alpine. Команда npm ci устанавливает зависимости строго по файлу package-lock.json, включая sequelize-cli, который необходим для автоматического выполнения миграций. При запуске контейнера сначала выполняется команда db:migrate, создающая таблицы базы данных, а затем запускается сервер server.js. Текст Dockerfile приведён в листинге 1.')
    add_listing('Листинг 1 – Dockerfile серверной части', read_text('Dockerfile'))
    add_body('Инструкция EXPOSE 3000 объявляет внутренний порт приложения, а CMD в форме shell-команды обеспечивает последовательный запуск миграций и сервера. Каталог /app/logs подключён к именованному тому backend-logs, что позволяет сохранять журналы между перезапусками контейнера.')

    add_body('Клиентская часть собирается многоэтапным Dockerfile на базе node:18-alpine и nginx:alpine. На этапе builder устанавливаются зависимости и выполняется производственная сборка Vite с передачей аргумента VITE_API_URL, а в итоговый образ Nginx копируется только каталог dist и конфигурационный файл nginx.conf. Содержимое файла client/Dockerfile приведено в листинге 2.')
    add_listing('Листинг 2 – Dockerfile клиентской части (многоэтапная сборка)', read_text('client/Dockerfile'))
    add_body('Файл client/nginx.conf настроен на раздачу статических файлов React и проксирование запросов к API по путям /auth, /tickets, /admin/, /profile и /api, а также WebSocket-соединений Socket.IO по пути /socket.io на сервис backend:3000 внутри сети Docker. Для клиентского маршрута /admin предусмотрена отдельная директива, возвращающая index.html, чтобы прямое открытие страницы администратора обрабатывалось React Router.')

    add_body('Многоконтейнерная конфигурация описана в файле docker-compose.yml. Она включает сервисы backend, frontend и db, пользовательскую сеть app-network типа bridge и два именованных тома pgdata и backend-logs. Сервис db использует образ postgres:15-alpine, переменные POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB и том pgdata для хранения данных в каталоге /var/lib/postgresql/data. Сервис backend подключается к базе по имени db, использует переменные из .env, публикует порт 3000 и запускается только после перехода базы данных в состояние healthy благодаря условию condition: service_healthy. Файл docker-compose.yml приведён в листинге 3.')
    add_listing('Листинг 3 – Файл docker-compose.yml', read_text('docker-compose.yml'))

    add_body('В работе реализован ряд дополнительных требований. Переменные окружения вынесены в файл .env и подключаются директивой env_file для сервисов backend и db. Для базы данных и серверной части настроены healthcheck: pg_isready проверяет готовность PostgreSQL, а wget --spider обращается к корневому маршруту http://localhost:3000/, возвращающему JSON-ответ о состоянии сервиса. Зависимость backend от db задана с условием service_healthy, что исключает попытку подключения до готовности базы. Именованные тома pgdata и backend-logs обеспечивают сохранение данных базы и журналов. Роль обратного прокси выполняет Nginx в контейнере frontend, который одновременно раздаёт статику React и перенаправляет запросы к API и Socket.IO. Изоляция сервисов обеспечивается отдельной пользовательской сетью app-network.')

    add_body('Сборка и запуск выполняются из корневого каталога проекта командой docker compose up -d --build. После сборки проверяются запущенные контейнеры командами docker ps и docker compose ps, а работа приложения — открытием адреса http://localhost в браузере и обращением к http://localhost:3000/. При необходимости демонстрационные данные добавляются командой docker compose exec backend npx sequelize-cli db:seed --seed 20260923000451-demo-tickets.js, журналы просматриваются командой docker compose logs -f backend, а остановка выполняется командой docker compose down. Результат проверки контейнеров показан на рисунке 1.')
    add_figure(IMG_DOCKER, 'Рисунок 1 – Проверка работы контейнеров командами docker ps и docker compose ps', width_cm=16.0)
    add_body('После запуска стек доступен по адресу http://localhost. На странице отображается список лотерейных билетов пользователя, доступны покупка и оплата билетов, экспорт в CSV, чат с опросами и панель администратора, а серверное API отвечает на запросы по адресу http://localhost:3000. Скриншот работающего приложения в браузере приведён на рисунке 2.')
    add_figure(IMG_APP, 'Рисунок 2 – Работа приложения в браузере по адресу http://localhost', width_cm=15.5)

    # --- 4 КОНТРОЛЬНЫЕ ВОПРОСЫ ---
    add_h1('4 КОНТРОЛЬНЫЕ ВОПРОСЫ')
    add_blank()
    qa = [
        ('4.1 Чем отличается Docker-образ от Docker-контейнера?',
         'Docker-образ — это неизменяемый многослойный шаблон файловой системы, зависимостей и настроек, хранящийся в локальном кэше или реестре. Docker-контейнер — это запущенный экземпляр образа с собственным процессом, сетевым пространством и тонким записываемым слоем поверх слоёв образа. Один образ может использоваться для запуска множества независимых контейнеров.'),
        ('4.2 Для чего используется инструкция COPY --from=builder в многоэтапной сборке?',
         'Инструкция COPY --from=builder копирует результат сборки из промежуточного этапа builder в итоговый образ. Для React-приложения так переносится только каталог dist со статическими файлами в образ Nginx, благодаря чему в итоговый образ не попадают исходный код, node_modules и инструменты сборки, а его размер существенно уменьшается.'),
        ('4.3 Как в Docker Compose организовать связь между контейнерами по имени сервиса?',
         'Сервисы необходимо подключить к одной пользовательской сети, например app-network. В такой сети Docker запускает встроенный DNS-сервер, который сопоставляет имя сервиса с его IP-адресом, поэтому backend может обращаться к базе по адресу db:5432, а frontend проксировать запросы на http://backend:3000. Использовать localhost внутри контейнера нельзя, так как он указывает на сам контейнер.'),
        ('4.4 Что такое том (volume) и зачем он нужен для базы данных?',
         'Том — это механизм постоянного хранения данных Docker вне записываемого слоя контейнера. Для базы данных том монтируется в каталог /var/lib/postgresql/data, поэтому данные сохраняются при перезапуске, обновлении образа и удалении контейнера. В проекте используется именованный том pgdata, создаваемый и управляемый Docker Compose.'),
        ('4.5 Как посмотреть логи запущенных контейнеров?',
         'Для отдельного контейнера используется команда docker logs <имя_или_id>, например docker logs -f --tail 100 node-lab1-backend-1 для непрерывного просмотра последних строк. В Docker Compose удобно применять docker compose logs -f backend или docker compose logs --since 10m для всех сервисов или выбранного сервиса.'),
        ('4.6 Как уменьшить размер Docker-образа? Назовите не менее 3 способов.',
         'Следует использовать минимальные базовые образы alpine или slim, применять многоэтапную сборку для отделения сборки от рабочего образа, добавлять .dockerignore для исключения node_modules, .git и других лишних файлов, устанавливать только производственные зависимости при возможности, объединять команды RUN и очищать кэш пакетных менеджеров в том же слое.'),
        ('4.7 Какая инструкция Dockerfile задаёт команду по умолчанию при запуске контейнера?',
         'Команду по умолчанию при запуске контейнера задаёт инструкция CMD. Если в Dockerfile присутствует ENTRYPOINT, то CMD задаёт аргументы по умолчанию для этой точки входа.'),
        ('4.8 В чём разница между CMD и ENTRYPOINT?',
         'ENTRYPOINT задаёт исполняемую команду, которая всегда запускается в контейнере, а CMD — команду или аргументы по умолчанию, которые можно переопределить аргументами docker run. CMD легко заменить при запуске контейнера, тогда как ENTRYPOINT переопределяется только флагом --entrypoint. Часто ENTRYPOINT используют для фиксированной программы, а CMD — для её параметров по умолчанию.'),
        ('4.9 Как в Docker Compose задать зависимость запуска контейнеров (чтобы база данных стартовала раньше backend)?',
         'В сервисе backend используется директива depends_on с указанием сервиса db. В современной версии Compose можно задать условие condition: service_healthy, как в проекте, при наличии healthcheck у базы данных, либо condition: service_started. Это гарантирует, что контейнер backend будет запущен только после того, как база данных начнёт принимать подключения.'),
        ('4.10 Как выполнить команду внутри запущенного контейнера (например, зайти в оболочку)?',
         'Используется команда docker exec с интерактивными флагами, например docker exec -it node-lab1-backend-1 sh или docker compose exec backend sh. Для базы данных можно выполнить docker compose exec db psql -U postgres -d lottery. Флаги -i и -t сохраняют ввод и псевдотерминал для интерактивной работы.'),
        ('4.11 Как пробросить порт с хоста в контейнер в Docker Compose?',
         'В описании сервиса используется раздел ports с записью «порт_хоста:порт_контейнера», например "80:80" для frontend и "3000:3000" для backend. При необходимости указывается протокол или привязка к конкретному интерфейсу, а порт базы данных в проекте намеренно не публикуется наружу, чтобы доступ к PostgreSQL был только внутри сети контейнеров.'),
        ('4.12 Как в Docker Compose использовать файл .env для переменных окружения?',
         'Файл .env в каталоге проекта автоматически подхватывается Docker Compose для подстановки переменных вроде ${DATABASE_URL} в самом docker-compose.yml. Чтобы передать переменные внутрь контейнера, применяется директива env_file: - .env, как сделано для backend и db в проекте. Файл .env не следует хранить в репозитории, а пример его содержимого размещают в .env.example.'),
        ('4.13 Что такое healthcheck в Docker и зачем он нужен?',
         'Healthcheck — это периодически выполняемая внутри контейнера команда, по результату которой Docker присваивает контейнеру состояние healthy или unhealthy. Он позволяет обнаружить зависший или некорректно работающий сервис и использовать условие condition: service_healthy в depends_on. В проекте проверяются готовность PostgreSQL командой pg_isready и HTTP-ответ backend через wget.'),
        ('4.14 Как опубликовать собственный образ в альтернативный реестр (например, GitLab Container Registry)?',
         'Необходимо выполнить docker login registry.gitlab.com, затем присвоить образу тег командой docker tag myapp:latest registry.gitlab.com/пользователь/проект/myapp:latest и отправить его командой docker push. В GitLab CI/CD это автоматизируется через переменные CI_REGISTRY, CI_REGISTRY_IMAGE и CI_JOB_TOKEN.'),
        ('4.15 Что произойдёт, если не смонтировать volume для базы данных? Что будет при перезапуске контейнера?',
         'Без тома данные будут записываться в записываемый слой контейнера. При обычном docker restart контейнера они сохранятся, однако при удалении и пересоздании контейнера, например при docker compose down или обновлении образа, все данные будут потеряны. Для долговременного хранения данных необходим том pgdata.'),
        ('4.16 Как в Docker Compose масштабировать сервис (например, backend) до нескольких экземпляров? Какие ограничения?',
         'Масштабирование выполняется командой docker compose up -d --scale backend=3. Нельзя задавать фиксированный container_name и публиковать один и тот же порт хоста для нескольких реплик, поэтому используют обратный прокси или балансировщик. Приложение должно быть stateless или хранить сессии и события Socket.IO в общем хранилище, например в Redis.'),
    ]
    for q, a in qa:
        add_h2(q)
        add_body(a)

    # --- ЗАКЛЮЧЕНИЕ ---
    add_h1('ЗАКЛЮЧЕНИЕ')
    add_blank()
    add_body('В ходе выполнения лабораторной работы освоены технологии контейнеризации Docker и многоконтейнерного запуска приложений с помощью Docker Compose. Разработаны Dockerfile для серверной части на Node.js и Express и многоэтапный Dockerfile для клиентской части на React с итоговым образом Nginx, подготовлен файл docker-compose.yml с сервисами backend, frontend и db, пользовательской сетью и томами для хранения данных и журналов.')
    add_body('Реализованы дополнительные требования: использование файла .env для переменных окружения, healthcheck для backend и PostgreSQL с условием service_healthy в depends_on, именованные тома pgdata и backend-logs, обратное проксирование через Nginx и изоляция сервисов в отдельной сети. Сборка и запуск стека выполняются командой docker compose up -d --build без ошибок, контейнеры переходят в состояние healthy, приложение доступно по адресу http://localhost, а серверная часть — по адресу http://localhost:3000. Код проекта размещён в репозитории GitHub в ветке lab28.')

    doc.save(OUT)
    print('Saved', OUT)


if __name__ == '__main__':
    main()
