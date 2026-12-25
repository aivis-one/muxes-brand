// The brand's packages, checked before they are released.
//
//   node ci/check.mjs [<root>]     check skin/ and texts/ of <root>
//   node ci/check.mjs --selftest   planted defects must be refused
//
// The judge is ./package.js, the very module that checks a package on a server, and
// ./texts.json is the list of the texts there must be, with the placeholders of each. The
// product has the same two files, and its CI compares them byte for byte with those of the
// brand it is pinned to: a change of either is a commit here first, then a release, then a
// commit there.
//
// The server only warns of a brand that is refused, and puts it on all the same, so this
// check is what stands between a slip of the pen and the page.
//
// Its words are Russian (SAID): they are read by whoever edits the texts on the site of
// GitHub. In CI each problem is at its line of the file, too. Any problem is exit 1.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import engine from './package.js'

const HERE = fileURLToPath(import.meta.url)
const ROOT = path.dirname(path.dirname(HERE))
const RULES = path.join(path.dirname(HERE), 'texts.json')

function temporary(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-'))
  try {
    return run(dir)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

// What the judge says -> the same for a person. What is not here is shown as it is said.
const SAID = [
  [/^is missing$/, () => 'нет этой надписи. Верните строку с этим именем'],
  [/^is empty$/, () => 'надпись пустая'],
  [/^is there twice$/, () => 'записана дважды. Оставьте одну строку'],
  [/^is in no section$/, () => 'фраза стоит не в разделе'],
  [/^(\[.*) is no section$/, (head) => `${head} -- такого раздела или пометки нет`],
  [/^(\[.*\]) has no phrase$/, (head) => `в разделе ${head} нет ни одной фразы`],
  [/^(=.*) is no part of the book$/, (head) => `${head} -- такой части в книге нет`],
  [/^the part ([A-Z]+) is missing$/, (name) => `в книге нет части ${name}, или она пустая`],
  [/^\[untitled\] has one line$/, () => 'в разделе [untitled] -- только одна строка'],
  [/^a word alone/, () => 'здесь нужны просто слова, без скобок и знаков'],
  [/^has a brace without its pair$/, () => 'у фигурной скобки нет пары'],
  [
    /^is no line of a letter$/,
    () => 'строка сбита. Проверьте кавычки, отступ слева и то, что слово перед двоеточием прежнее',
  ],
  [/^has no line (\S+)$/, (name) => `в этом сообщении нет строки ${name}`],
  [/^line (\S+) is nothing here$/, (name) => `строки ${name} в этом сообщении не бывает. Уберите её`],
  [/^has a sign of markup$/, () => 'знаков < > & в сообщении бота нельзя'],
  [/^has no word$/, () => 'во фразе нет ни одного слова'],
  [/^not a string$/, () => 'надпись должна стоять в кавычках'],
  [/^has no (\{.*\})$/, (hole) => `потеряна подстановка ${hole}. Верните её вместе со скобками`],
  [/^(\{.*\}) is nothing here$/, (hole) => `подстановки ${hole} здесь не бывает. Уберите её`],
  [/^longer than 120 characters$/, () => 'длиннее 120 знаков, если считать название трека за 50, а имя гостя за 20'],
  [/^longer than (\d+) characters$/, (most) => `длиннее ${most} знаков`],
  [/^has markup/, () => 'похоже на разметку: знак < нельзя ставить перед буквой'],
  [/^has a control character$/, () => 'есть невидимый служебный знак. Наберите надпись заново'],
  [/^a key of a-z/, () => 'в имени надписи — только маленькие латинские буквы, цифры и _'],
  [/^not JSON/, () => 'файл испорчен'],
  [/^not an object of texts$/, () => 'файл должен начинаться с { и кончаться на }'],
  [/^language (\S+) is not one/, (code) => `языка ${code} у сервиса нет. Удалите файл`],
  [/^not a file of this package/, () => 'лишний файл, такому здесь не место'],
  [/^executable/, () => 'файл помечен как программа, а в бренде программ нет'],
  [/^larger than (\d+) bytes$/, (most) => `файл больше ${most} байт`],
  [/^missing$/, () => 'файла нет'],
  [/^(\d+)\.x: this frontend reads (\d+)\.x$/, (is, wanted) => `версия ${is}, а нужна ${wanted}`],
  [/^a required token is missing$/, () => 'нет обязательного цвета или шрифта'],
  [/^a required asset is missing$/, () => 'нет обязательной картинки'],
  [/^not a #hex color/, () => 'цвет пишется так: #1a73e8'],
  [/^reference (\S+) does not resolve$/, (name) => `${name} ни на что не указывает`],
  [/^has a script$/, () => 'в картинке программа'],
  [/^has an event handler$/, () => 'в картинке программа'],
  [/^has a link out of the file$/, () => 'в картинке ссылка наружу'],
]

function inRussian(text) {
  for (const [form, say] of SAID) {
    const found = form.exec(text)
    if (found) return say(...found.slice(1))
  }
  return text
}

// The first line that cannot be one of a file of texts: `"name": "text",`, with a comma
// unless it is the last one.
const ENTRY = /^\s*"(?:[^"\\]|\\.)*"\s*:\s*"(?:[^"\\]|\\.)*"\s*(,?)\s*$/
function brokenLine(lines) {
  const full = lines.map((text, at) => [text, at + 1]).filter(([text]) => text.trim() !== '')
  for (const [at, [text, number]] of full.entries()) {
    if (at === 0 || at === full.length - 1) {
      if (text.trim() !== (at === 0 ? '{' : '}')) return number
      continue
    }
    const entry = ENTRY.exec(text)
    if (!entry || (entry[1] === ',') !== at < full.length - 2) return number
  }
  return 0
}

// `file: where: text` of the judge, told for a person: {file, line, text}.
function told(part, problem) {
  const [, file, rest] = /^(\S+?): (.*)$/s.exec(problem) ?? [null, '', problem]
  const at = path.join(part, file)
  const lines = fs.statSync(at, { throwIfNoEntry: false })?.isFile()
    ? fs.readFileSync(at, 'utf8').split('\n')
    : []
  if (/^not JSON/.test(rest)) {
    const line = brokenLine(lines)
    const where = line ? ` в строке ${line}. Проверьте кавычки и запятую` : ''
    return { file: at, line, text: inRussian(rest) + where }
  }
  const numbered = /^line (\d+): (.*)$/s.exec(rest)
  if (numbered) return { file: at, line: Number(numbered[1]), text: inRussian(numbered[2]) }
  const [, name, what] = /^([\w. -]+?): (.*)$/s.exec(rest) ?? [null, '', rest]
  if (!name || inRussian(rest) !== rest) return { file: at, line: 0, text: inRussian(rest) }
  const line = lines.findLastIndex((text) => text.trim().startsWith(`"${name}"`)) + 1
  return { file: at, line, text: `«${name}»: ${inRussian(what)}` }
}

function check(root) {
  process.chdir(root)
  const problems = [
    ...engine.checkSkin('skin').problems.map((each) => told('skin', each)),
    ...engine.checkTexts('texts', RULES).problems.map((each) => told('texts', each)),
  ]
  for (const { file, line, text } of problems) {
    console.error(`${file}${line ? `, строка ${line}` : ''}: ${text}`)
    if (process.env.GITHUB_ACTIONS === 'true') {
      console.log(`::error file=${file}${line ? `,line=${line}` : ''}::${text}`)
    }
  }
  if (problems.length > 0) {
    console.error(`Ошибок: ${problems.length}. Пока они есть, кнопка release ничего не выпустит.`)
    return 1
  }
  console.log('Вид и надписи в порядке, можно выпускать.')
  return 0
}

// -- the selftest -------------------------------------------------------------

// ``file`` of the copy with ``change`` made to its text; one that changes
// nothing plants nothing.
const edit = (file, change) => (root) => {
  const at = path.join(root, file)
  const before = fs.readFileSync(at, 'utf8')
  const after = change(before)
  if (after === before) {
    throw new Error(`nothing was planted in ${file}`)
  }
  fs.writeFileSync(at, after)
}
const add = (file, text) => (root) => fs.writeFileSync(path.join(root, file), text)
const remove = (file) => (root) => fs.rmSync(path.join(root, file), { recursive: true })

const LOGO = 'skin/assets/logo.svg'
const COLORS = 'skin/tokens/color.tokens.json'
const TEXTS = 'texts/ui/ru.json'
const PHRASES = 'texts/mc/ru.txt'
const BOOK = 'texts/mc/ru.md'
const LETTERS = 'texts/comms/ru.yaml'
const inLogo = (tag) => edit(LOGO, (text) => text.replace('</svg>', `${tag}</svg>`))

// ``value`` as the text of ``name``, written as a person writes it.
const text = (name, value) =>
  edit(TEXTS, (all) =>
    all.replace(new RegExp(`^( {2}"${name}": )".*"(,?)$`, 'm'), `$1"${value}"$2`),
  )
// The first lines of the phrases, before all that is there.
const phrase = (line) => edit(PHRASES, (all) => `[near]\n${line}\n${all}`)
const order = (line) => edit(PHRASES, (all) => `[order]\n${line}\n${all}`)
// Where in the letters ``what`` stands.
const at = (what) => {
  const lines = fs.readFileSync(path.join(ROOT, LETTERS), 'utf8').split('\n')
  return `${LETTERS}, строка ${lines.findIndex((line) => line.includes(what)) + 1}`
}
// The line of the letters that has ``before``, with ``after`` in its place.
const letter = (before, after) => edit(LETTERS, (all) => all.replace(before, after))
const lost = edit(TEXTS, (all) => all.replace(/^( {2}"\w+": ".*)\{\w+\}/m, '$1'))

// name -> [what is planted, the whole of what the check must say of it]
const DEFECTS = {
  'no required color': [
    edit(COLORS, (text) => text.replace('"surface"', '"surfaces"')),
    'skin/tokens/: «color.surface»: нет обязательного цвета или шрифта',
  ],
  'not a color': [
    edit(COLORS, (text) => text.replace('#fafafa', 'white')),
    'skin/tokens/color.tokens.json: «color.surface»: цвет пишется так: #1a73e8',
  ],
  'a reference to nothing': [
    edit(COLORS, (text) => text.replace('{color.brand.primary}', '{color.brand.none}')),
    'skin/tokens/color.tokens.json: «color.link»: {color.brand.none} ни на что не указывает',
  ],
  'no logo': [remove(LOGO), 'skin/assets/logo.svg: нет обязательной картинки'],
  'a script in the logo': [
    inLogo('<script>x()</script>'),
    'skin/assets/logo.svg: в картинке программа',
  ],
  'an event handler in the logo': [
    inLogo('<g onload="x()"/>'),
    'skin/assets/logo.svg: в картинке программа',
  ],
  'a link out of the logo': [
    inLogo('<image href="https://x.test/a.png"/>'),
    'skin/assets/logo.svg: в картинке ссылка наружу',
  ],
  'an executable file': [
    (root) => fs.chmodSync(path.join(root, LOGO), 0o755),
    'skin/assets/logo.svg: файл помечен как программа, а в бренде программ нет',
  ],
  'code in the skin': [
    add('skin/look.js', 'x()\n'),
    'skin/look.js: лишний файл, такому здесь не место',
  ],
  'no manifest of the skin': [
    remove('skin/primer-package.yaml'),
    'skin/primer-package.yaml: файла нет',
  ],
  'no manifest of the texts': [
    remove('texts/primer-package.yaml'),
    'texts/primer-package.yaml: файла нет',
  ],
  'another contract': [
    edit('texts/primer-package.yaml', (text) => text.replace('2.3', '1.0')),
    'texts/primer-package.yaml: «contract»: версия 1, а нужна 2',
  ],
  'a language of nobody': [
    add('texts/ui/en.json', '{\n"title": "M"\n}\n'),
    'texts/ui/en.json: языка en у сервиса нет. Удалите файл',
  ],
  'no language': [remove(TEXTS), 'texts/ui/ru.json: файла нет'],
  'a text gone': [
    edit(TEXTS, (text) => text.replace(/^ {2}"retry".*\n/m, '')),
    'texts/ui/ru.json: «retry»: нет этой надписи. Верните строку с этим именем',
  ],
  'a text under a wrong name': [
    edit(TEXTS, (text) => text.replace('"retry"', '"retri"')),
    'texts/ui/ru.json: «retry»: нет этой надписи. Верните строку с этим именем',
  ],
  'an empty text': [text('retry', ' '), 'texts/ui/ru.json, строка 5: «retry»: надпись пустая'],
  'markup in a text': [
    text('retry', '<b>x</b>'),
    'texts/ui/ru.json, строка 5: «retry»: похоже на разметку: знак < нельзя ставить перед буквой',
  ],
  'too long a text': [
    text('retry', 'x'.repeat(501)),
    'texts/ui/ru.json, строка 5: «retry»: длиннее 500 знаков',
  ],
  'a placeholder nobody fills': [
    text('retry', 'x {count}'),
    'texts/ui/ru.json, строка 5: «retry»: подстановки {count} здесь не бывает. Уберите её',
  ],
  'a text written twice': [
    edit(TEXTS, (text) => text.replace('{\n', '{\n  "retry": "x",\n')),
    'texts/ui/ru.json, строка 6: «retry»: записана дважды. Оставьте одну строку',
  ],
  'a comma gone': [
    edit(TEXTS, (text) => text.replace(/^( {2}"retry".*),$/m, '$1')),
    'texts/ui/ru.json, строка 5: файл испорчен в строке 5. Проверьте кавычки и запятую',
  ],
  'a quote inside a text': [
    text('retry', 'x "y" z'),
    'texts/ui/ru.json, строка 5: файл испорчен в строке 5. Проверьте кавычки и запятую',
  ],
  'no phrases': [remove(PHRASES), 'texts/mc/ru.txt: файла нет'],
  'a phrase in no section': [
    edit(PHRASES, (all) => `Раз.\n${all}`),
    'texts/mc/ru.txt, строка 1: фраза стоит не в разделе',
  ],
  'a section nobody knows': [
    edit(PHRASES, (all) => `[chat]\nРаз.\n${all}`),
    'texts/mc/ru.txt, строка 1: [chat] -- такого раздела или пометки нет',
  ],
  'a name of nobody': [
    phrase('Это {guest}.'),
    'texts/mc/ru.txt, строка 2: подстановки {guest} здесь не бывает. Уберите её',
  ],
  'a brace alone': [phrase('Это {track.'), 'texts/mc/ru.txt, строка 2: у фигурной скобки нет пары'],
  'a long phrase': [
    phrase('а'.repeat(71) + '{track}'),
    'texts/mc/ru.txt, строка 2: длиннее 120 знаков, если считать название трека за 50, а имя гостя за 20',
  ],
  'an order of nobody': [
    order('Это {track}.'),
    'texts/mc/ru.txt, строка 2: потеряна подстановка {guest}. Верните её вместе со скобками',
  ],
  'a long order': [
    order('а'.repeat(51) + '{guest}{track}'),
    'texts/mc/ru.txt, строка 2: длиннее 120 знаков, если считать название трека за 50, а имя гостя за 20',
  ],
  'a phrase with no word': [
    phrase('...'),
    'texts/mc/ru.txt, строка 2: во фразе нет ни одного слова',
  ],
  'no book': [remove(BOOK), 'texts/mc/ru.md: файла нет'],
  'a part of the book gone': [
    edit(BOOK, (all) => all.replace('=== LIGHT ===\n', '')),
    'texts/mc/ru.md: в книге нет части LIGHT, или она пустая',
  ],
  'a part of the book with nothing in it': [
    edit(BOOK, (all) => all.replace(/(=== HARSH ===\n)[^]*/, '$1\n')),
    'texts/mc/ru.md: в книге нет части HARSH, или она пустая',
  ],
  'a part of the book nobody knows': [
    edit(BOOK, (all) => `=== CHAT ===\nx\n${all}`),
    'texts/mc/ru.md, строка 1: === CHAT === -- такой части в книге нет',
  ],
  'no letters': [remove(LETTERS), 'texts/comms/ru.yaml: файла нет'],
  'a letter gone': [
    letter('offer.same:', 'offer.sam:'),
    'texts/comms/ru.yaml: «offer.same»: нет этой надписи. Верните строку с этим именем',
  ],
  'a quote inside a letter': [
    letter('Это не трек.', 'Это "не" трек.'),
    `${at('Это не трек.')}: строка сбита. Проверьте кавычки, отступ слева и то, что слово перед двоеточием прежнее\n${at('offer.not_music:')}: в этом сообщении нет строки title`,
  ],
  'a letter without its name': [
    letter('«{party}» кончилась', 'кончилась'),
    `${at('offer.over:')}: потеряна подстановка {party}. Верните её вместе со скобками`,
  ],
  'a name a letter has not': [
    letter('Это не трек.', 'Это не {track}.'),
    `${at('offer.not_music:')}: подстановки {track} здесь не бывает. Уберите её`,
  ],
  'markup in a letter': [
    letter('Это не трек.', '<b>Это</b> не трек.'),
    `${at('Это не трек.')}: знаков < > & в сообщении бота нельзя`,
  ],
  'a button gone': [
    letter('    buttons.no: "Нет"\n', ''),
    `${at('ask.new:')}: в этом сообщении нет строки buttons.no`,
  ],
  'a button nobody asked for': [
    letter('body: "Гостю отвечу вежливо."', 'body: "x"\n    buttons.yes: "Да"'),
    `${at('ask.declined:')}: строки buttons.yes в этом сообщении не бывает. Уберите её`,
  ],
  'a button with a name in it': [
    letter('buttons.no: "Нет"', 'buttons.no: "Нет {track}"'),
    `${at('buttons.no:')}: подстановки {track} здесь не бывает. Уберите её`,
  ],
  'too long a button': [
    letter('buttons.no: "Нет"', `buttons.no: "${'а'.repeat(33)}"`),
    `${at('buttons.no:')}: длиннее 32 знаков`,
  ],
  'an empty letter': [letter('Это не трек.', ' '), `${at('Это не трек.')}: надпись пустая`],
  'a section with no phrase': [
    edit(PHRASES, (all) => all.replaceAll(/^\[after[^\]]*\]\n[^[]*/gm, '')),
    'texts/mc/ru.txt: в разделе [after] нет ни одной фразы\ntexts/mc/ru.txt: в разделе [after spare] нет ни одной фразы',
  ],
}

// The check as CI runs it: its exit code and what it says.
function run(root) {
  const env = { ...process.env, GITHUB_ACTIONS: 'false' }
  const done = spawnSync(process.execPath, [HERE, root], { encoding: 'utf8', env })
  return { code: done.status, said: done.stderr.trim().split('\n').slice(0, -1).join('\n') }
}

function planted(plant) {
  return temporary((root) => {
    ;['skin', 'texts'].forEach((part) =>
      fs.cpSync(path.join(ROOT, part), path.join(root, part), { recursive: true }),
    )
    plant(root)
    return run(root)
  })
}

function selftest() {
  const wrong = []
  if (run(ROOT).code !== 0) {
    wrong.push('the brand itself does not pass')
  }
  Object.entries(DEFECTS).forEach(([name, [plant, said]]) => {
    const found = planted(plant)
    if (found.code !== 1 || found.said !== said) {
      wrong.push(`${name}: exit ${found.code}, said ${JSON.stringify(found.said)}, not ${said}`)
    }
  })
  const found = planted(lost)
  if (found.code !== 1 || !/: потеряна подстановка \{\w+\}/.test(found.said)) {
    wrong.push(`a placeholder lost: ${JSON.stringify(found)}`)
  }
  wrong.forEach((line) => console.error(`selftest: ${line}`))
  console.log(`selftest: ${Object.keys(DEFECTS).length + 1} planted, ${wrong.length} wrong`)
  return wrong.length === 0 ? 0 : 1
}

const [asked, ...more] = process.argv.slice(2)
if (more.length > 0) {
  console.error('usage: node ci/check.mjs [<root> | --selftest]')
  process.exitCode = 2
} else {
  process.exitCode = asked === '--selftest' ? selftest() : check(asked ?? ROOT)
}
