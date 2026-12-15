from html import escape
from pathlib import Path
from textwrap import dedent


WIDTH = 1120
NAVY = '#142e48'
LINE = '#315471'
SLATE = '#41627b'
LIGHT = '#e8eff5'
PALE = '#f3f7fa'
BORDER = '#9db1c1'
ORANGE = '#97500f'
WHITE = '#ffffff'
OUT = Path(__file__).resolve().parents[1] / 'materials' / 'diagrams'


class Diagram:
    def __init__(self, height, title, description, level):
        self.height = height
        self.title = title
        self.description = description
        self.items = []
        self.rect(0, 0, WIDTH, height, fill=WHITE, stroke='none', radius=0)
        self.text(39, 43, title, size=32, bold=True)
        self.text(1081, 42, level, size=21, bold=True, fill=ORANGE, anchor='end')
        self.path([(39, 62), (1081, 62)], stroke=BORDER, width=2)

    def rect(self, x, y, w, h, fill=LIGHT, stroke=BORDER, radius=12, dashed=False):
        dash = ' stroke-dasharray="9 6"' if dashed else ''
        self.items.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="2"{dash}/>'
        )

    def circle(self, x, y, radius, fill=WHITE, stroke=LINE):
        self.items.append(
            f'<circle cx="{x}" cy="{y}" r="{radius}" fill="{fill}" '
            f'stroke="{stroke}" stroke-width="2.3"/>'
        )

    def text(self, x, y, label, size=21, fill=NAVY, bold=False, anchor='start'):
        weight = 700 if bold else 400
        self.items.append(
            f'<text x="{x}" y="{y}" fill="{fill}" font-size="{size}" '
            f'font-weight="{weight}" text-anchor="{anchor}">{escape(label)}</text>'
        )

    def lines(self, x, y, labels, size=20, spacing=25, fill=NAVY):
        for offset, label in enumerate(labels):
            self.text(x, y + offset * spacing, label, size=size, fill=fill)

    def path(self, points, stroke=LINE, width=2.6, arrow=False):
        coords = ' L '.join(f'{x} {y}' for x, y in points)
        marker = ' marker-end="url(#arrow)"' if arrow else ''
        self.items.append(
            f'<path d="M {coords}" fill="none" stroke="{stroke}" stroke-width="{width}" '
            f'stroke-linecap="round" stroke-linejoin="round"{marker}/>'
        )

    def box(self, x, y, w, h, title, kind, description, dark=False, size=24):
        face = NAVY if dark else LIGHT
        foreground = WHITE if dark else NAVY
        secondary = LIGHT if dark else SLATE
        self.rect(x, y, w, h, fill=face, stroke=LINE)
        self.text(x + 16, y + 29, title, size=size, bold=True, fill=foreground)
        self.text(x + 16, y + 52, kind, size=17, fill=secondary)
        self.lines(x + 16, y + 79, description, size=19, spacing=24, fill=foreground)

    def actor(self, x, y, w, title, description):
        self.rect(x, y, w, 75, fill=PALE, stroke=LINE)
        self.circle(x + 26, y + 22, 6, fill=LINE, stroke=LINE)
        self.path([(x + 15, y + 37), (x + 18, y + 33), (x + 34, y + 33), (x + 37, y + 37)], width=2.4)
        self.text(x + 49, y + 33, title, size=23, bold=True)
        self.text(x + 16, y + 60, description, size=18, fill=SLATE)

    def legend(self, y, rows):
        self.rect(39, y, 1042, 24 + 24 * len(rows), fill=PALE, stroke='none', radius=10)
        self.lines(54, y + 26, rows, size=18, spacing=24, fill=SLATE)

    def save(self, name):
        svg = dedent(f'''\
        <svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{self.height}"
             viewBox="0 0 {WIDTH} {self.height}" role="img" aria-labelledby="title desc"
             font-family="Arial, sans-serif">
          <title id="title">{escape(self.title)}</title>
          <desc id="desc">{escape(self.description)}</desc>
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10"
                    markerHeight="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="{LINE}"/>
            </marker>
          </defs>
        ''')
        (OUT / f'{name}.svg').write_text(svg + '\n'.join(self.items) + '\n</svg>\n', encoding='utf-8')


def draw_context():
    diagram = Diagram(
        505, 'Системный контекст «2much competition»',
        'Организатор, судья и зритель взаимодействуют с системой S1. Внешних систем в пилоте нет.',
        'C4 · L1',
    )
    diagram.actor(40, 100, 303, 'А1 · Организатор', 'Отвечает за ход турнира')
    diagram.actor(40, 216, 303, 'А2 · Судья', 'Фиксирует ход встречи')
    diagram.actor(40, 332, 303, 'А3 · Зритель', 'Следит за матчами')
    diagram.box(742, 108, 338, 291, 'S1 · 2much competition', 'Программная система',
                ['Ведёт каталог команд,', 'создаёт сетку на выбывание,', 'принимает и исправляет счёт,',
                 'продвигает победителей.', 'Показывает табло, историю', 'и выдаёт протокол.'], dark=True)
    for y, title, detail in [
        (146, 'L1 · Ведёт турнир и каталог', 'Исправляет счёт, читает историю и CSV'),
        (262, 'L2 · Ведёт встречи', 'Указывает счёт, время, корт и исход'),
        (378, 'L3 · Открывает публичное табло', 'Следит за сеткой и результатами'),
    ]:
        diagram.path([(343, y), (741, y)], arrow=True)
        diagram.text(363, y - 10, title, size=22, bold=True)
        diagram.text(363, y + 24, detail, size=18, fill=SLATE)
    diagram.legend(429, ['А1–А3 — люди в прикладных ролях. Тёмный блок — программная система.',
                         'Стрелка направлена от инициатора к системе. Внешних программных сервисов нет.'])
    diagram.save('context')


def draw_containers():
    diagram = Diagram(
        680, 'Контейнеры «2much competition»',
        'Три роли работают через браузер. Браузер обращается к серверу Node.js, сервер ведёт хранилище SQLite.',
        'C4 · L2',
    )
    diagram.actor(40, 94, 310, 'А1 · Организатор', 'Локальное управление и каталог')
    diagram.actor(405, 94, 310, 'А2 · Судья', 'Рабочая ссылка турнира')
    diagram.actor(770, 94, 310, 'А3 · Зритель', 'Публичная ссылка на табло')
    diagram.rect(39, 330, 1042, 225, fill=PALE, stroke=LINE, dashed=True)
    diagram.text(1061, 358, 'Граница системы S1', size=19, fill=SLATE, bold=True, anchor='end')
    diagram.path([(195, 169), (195, 374)], arrow=True)
    diagram.text(174, 223, 'L4 · Ведёт', size=21, bold=True, anchor='end')
    diagram.text(174, 250, 'турнир', size=20, anchor='end')
    diagram.path([(560, 169), (560, 242), (255, 242), (255, 374)], arrow=True)
    diagram.text(280, 231, 'L5 · Ведёт встречи', size=21, bold=True)
    diagram.path([(925, 169), (925, 297), (316, 297), (316, 374)], arrow=True)
    diagram.text(611, 286, 'L6 · Открывает табло', size=21, bold=True)
    diagram.box(61, 375, 276, 150, 'C1 · Браузерное приложение', 'HTML, CSS, JavaScript',
                ['Показывает каталог, сетку', 'и табло, принимает ввод.'], size=17)
    diagram.box(426, 375, 267, 150, 'C2 · Серверное приложение', 'Node.js · http · node:sqlite',
                ['Проверяет доступ', 'и выполняет правила.'], size=17, dark=True)
    diagram.box(782, 375, 277, 150, 'C3 · Хранилище турниров', 'SQLite · файл на диске',
                ['Хранит команды, турниры,', 'участников, матчи и журнал.'], size=18)
    for x1, x2, code, tech in [(337, 425, 'L7', 'HTTP'), (693, 781, 'L8', 'SQL')]:
        midpoint = (x1 + x2) / 2
        diagram.path([(x1, 451), (x2, 451)], arrow=True)
        diagram.text(midpoint, 416, code, size=20, bold=True, anchor='middle')
        diagram.text(midpoint, 440, tech, size=19, anchor='middle', fill=SLATE)
    diagram.legend(573, ['Рамка — граница S1, А1–А3 — люди, C1–C3 — контейнеры.',
                         'L7 — запрашивает страницы и данные, отправляет команды (HTTP, JSON, CSV).',
                         'L8 — читает записи и фиксирует изменения (SQL через node:sqlite).'])
    diagram.save('containers')


def draw_components():
    diagram = Diagram(
        1021, 'Компоненты серверного приложения',
        'Контейнер C2 содержит K1–K5. Связи показывают работу браузера с HTTP-интерфейсом, '
        'управление турниром, пересчёт, запись, чтение и SQL-доступ к хранилищу.',
        'C4 · L3',
    )
    diagram.rect(39, 199, 1042, 551, fill=PALE, stroke=LINE, dashed=True)
    diagram.text(1062, 223, 'C2 · Серверное приложение [контейнер: Node.js]',
                 size=19, fill=SLATE, bold=True, anchor='end')
    diagram.box(362, 84, 396, 88, 'C1 · Браузерное приложение', 'Контейнер · HTML, CSS, JavaScript', [])
    diagram.box(367, 240, 386, 112, 'K1 · HTTP-интерфейс и права', 'Компонент · Node.js',
                ['Проверяет роль, направляет запрос.'], dark=True)
    diagram.box(62, 417, 290, 126, 'K2 · Турниры и посев', 'Компонент · Node.js',
                ['Ведёт каталог и публикацию,', 'создаёт турнир и список.'])
    diagram.box(415, 417, 290, 126, 'K4 · Фиксация счёта', 'Компонент · Node.js',
                ['Проверяет ревизию, пишет', 'результат и историю.'])
    diagram.box(768, 417, 290, 126, 'K5 · Чтение и экспорт', 'Компонент · Node.js',
                ['Формирует табло, историю', 'и протокол CSV.'])
    diagram.box(285, 622, 383, 112, 'K3 · Сетка и пересчёт', 'Компонент · Node.js',
                ['Строит сетку и пересчитывает ветвь.'])
    diagram.box(62, 824, 996, 103, 'C3 · Хранилище турниров', 'Контейнер данных · SQLite',
                ['Хранит команды, турниры, участников, матчи и события.'])

    diagram.path([(560, 172), (560, 239)], arrow=True)
    diagram.text(574, 187, 'L9 · Отправляет запросы · HTTP, JSON, CSV', size=18, bold=True)
    diagram.path([(472, 352), (472, 380), (207, 380), (207, 416)], arrow=True)
    diagram.text(223, 369, 'L10 · Передаёт команды', size=19, bold=True)
    diagram.path([(560, 352), (560, 416)], arrow=True)
    diagram.text(573, 403, 'L11 · Пишет счёт', size=19, bold=True)
    diagram.path([(655, 352), (655, 380), (913, 380), (913, 416)], arrow=True)
    diagram.text(675, 369, 'L12 · Запрашивает снимок', size=19, bold=True)
    diagram.path([(230, 543), (230, 590), (367, 590), (367, 621)], arrow=True)
    diagram.text(242, 579, 'L13 · Передаёт посев', size=19, bold=True)
    diagram.path([(518, 543), (518, 621)], arrow=True)
    diagram.text(530, 579, 'L14 · Запрашивает', size=17, bold=True)
    diagram.text(530, 601, 'пересчёт', size=17, bold=True)

    for x, y, code, detail in [
        (109, 543, 'L15 · SQL', 'Пишет каталог и посев'),
        (365, 734, 'L16 · SQL', 'Пишет сетку'),
        (694, 543, 'L17 · SQL', 'Фиксирует журнал'),
        (909, 543, 'L18 · SQL', 'Читает данные'),
    ]:
        diagram.path([(x, y), (x, 823)], arrow=True)
        diagram.text(x + 13, 781, code, size=19, bold=True)
        diagram.text(x + 13, 805, detail, size=18)
    diagram.legend(941, ['Рамка — C2, K1–K5 — компоненты внутри общего процесса. Технологии предварительные.',
                         'Стрелка — инициированное действие. Доступ к C3 — SQL через node:sqlite.'])
    diagram.save('components')


def er_entity(diagram, x, y, w, title, attrs, dark=False):
    face = NAVY if dark else LIGHT
    ink = WHITE if dark else NAVY
    h = 47 + 28 * (len(attrs) + 1)
    diagram.rect(x, y, w, h, fill=WHITE, stroke=LINE)
    diagram.rect(x + 1, y + 1, w - 2, 44, fill=face, stroke='none', radius=10)
    diagram.text(x + 14, y + 30, title, size=24, bold=True, fill=ink)
    diagram.path([(x, y + 45), (x + w, y + 45)], width=1.6)
    for index, attribute in enumerate(attrs):
        diagram.text(x + 14, y + 74 + index * 28, attribute,
                     size=20, fill=SLATE if index else ORANGE, bold=index == 0)


def end_mark(diagram, x, y, dx, dy, minimum, maximum):
    def point(distance, side):
        return x + dx * distance - dy * side, y + dy * distance + dx * side

    if maximum == 'N':
        diagram.path([point(2, 8), point(18, 0), point(2, -8)], width=2.3)
        minimum_position = 28
    else:
        diagram.path([point(8, -8), point(8, 8)], width=2.3)
        minimum_position = 18
    if minimum == 0:
        center = point(minimum_position, 0)
        diagram.circle(*center, 4.5)
    else:
        diagram.path([point(minimum_position, -8), point(minimum_position, 8)], width=2.3)


def relationship(diagram, points, start, end, label_at, label, size=19):
    diagram.path(points, width=2.3)
    for point, neighbor, cardinality in [(points[0], points[1], start),
                                        (points[-1], points[-2], end)]:
        dx = (neighbor[0] > point[0]) - (neighbor[0] < point[0])
        dy = (neighbor[1] > point[1]) - (neighbor[1] < point[1])
        end_mark(diagram, *point, dx, dy, *cardinality)
    diagram.text(*label_at, label, size=size, bold=True)


def draw_er():
    diagram = Diagram(
        849, 'Первичная модель данных турнира',
        'Турнир связан с участниками, матчами и событиями. Участник занимает слот А, '
        'слот Б или является победителем матча. Команда — отдельная сущность каталога. '
        'Кратности приведены в нотации вороньей лапки.',
        'ER',
    )
    er_entity(diagram, 52, 273, 299, 'Турнир',
              ['PK · номер турнира', 'Название', 'Дисциплина', 'Площадка', 'Дата', 'Статус', 'Ревизия'], dark=True)
    er_entity(diagram, 360, 112, 275, 'Участник',
              ['PK · номер в турнире', 'Имя', 'Посев'])
    er_entity(diagram, 810, 160, 261, 'Матч',
              ['PK · номер в турнире', 'Раунд', 'Позиция', 'Счёт А', 'Счёт Б', 'Статус', 'Расписание'])
    er_entity(diagram, 430, 486, 310, 'Событие',
              ['PK · номер события', 'Время', 'Роль автора', 'Действие', 'Подробности'])
    er_entity(diagram, 787, 465, 284, 'Команда',
              ['PK · номер команды', 'Название', 'Город', 'Дисциплина', 'Игроки', 'Ревизия'])
    one = (1, 1)
    many = (1, 'N')
    optional = (0, 1)
    zero_many = (0, 'N')
    relationship(diagram, [(193, 273), (193, 191), (360, 191)], one, many,
                 (205, 176), 'D1 · включает →', size=18)
    relationship(diagram, [(351, 409), (810, 409)], one, many,
                 (440, 396), 'D2 · состоит из →')
    relationship(diagram, [(225, 544), (225, 585), (430, 585)], one, many,
                 (240, 574), 'D3 · ведёт журнал →', size=17)
    for y, label in [(192, 'D4 · занимает А →'), (223, 'D5 · занимает Б →'), (253, 'D6 · побеждает →')]:
        relationship(diagram, [(635, y), (810, y)], optional, zero_many,
                     (646, y - 10), label, size=17)
    diagram.rect(39, 719, 1042, 114, fill=PALE, stroke='none', radius=10)
    for x, card, label in [(55, one, '1'), (262, optional, '0..1'),
                           (510, zero_many, '0..N'), (765, many, '1..N')]:
        diagram.path([(x, 744), (x + 50, 744)], width=2.3)
        end_mark(diagram, x, 744, 1, 0, *card)
        captions = {'1': 'ровно один', '0..1': 'ноль или один',
                    '0..N': 'ноль или много', '1..N': 'один или много'}
        diagram.text(x + 58, 750, f'{label} · {captions[label]}', size=17, fill=SLATE)
    diagram.lines(54, 783, ['PK — первичный идентификатор. Стрелка у подписи показывает, как читать связь.',
                           'Имя участника вводят вручную или копируют при посеве. Турнир хранит снимок имени.'],
                  size=18, spacing=25, fill=SLATE)
    diagram.save('er')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    draw_context()
    draw_containers()
    draw_components()
    draw_er()
