// The brand's packages, checked before they are released.
//
//   node ci/check.mjs <package.js> [<root>]     check skin/ and texts/ of <root>
//   node ci/check.mjs <package.js> --selftest   planted defects must be refused
//
// <package.js> is the module that checks a package in the image of the product's
// frontend; CI takes it from primer-blank at the commit pinned in ci.yml. Two
// things are this file's own. The product's languages: the module takes them
// from the product's built-in texts, which are not here. The name: the module
// takes a package with no `title`, and the page would then keep its own name
// without a word -- a brand without a name is refused.
//
// Every problem is printed with its package and file; any problem is exit 1.
//
// KNOWN CEILING: the rules here are a copy of the product's.
// 1. Mechanism: CI checks with package.js of primer-blank at a pinned commit, a
//    server with the file in the product's own image; once the product changes
//    its rules, a brand that is green here may be refused there.
// 2. Status: acknowledged by design.
// 3. Card: none -- the two files differ in a comment only.
// 4. Trigger: a change of the rules in the product's package.js, or a new
//    language of the product.
// 5. Fix: the commit in ci.yml, or LANGUAGES here, moved in the same delivery.
// 6. Rejected: a key to the product's repository in this open one.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = fileURLToPath(import.meta.url)
const ROOT = path.dirname(path.dirname(HERE))
const LANGUAGES = ['ru']

function temporary(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-'))
  try {
    return run(dir)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

// Every problem of the brand in the current directory.
function problemsOf(engine) {
  const skin = engine.checkSkin('skin').problems
  const { problems: said, texts } = temporary((languages) => {
    LANGUAGES.forEach((code) => fs.writeFileSync(path.join(languages, `${code}.json`), '{}'))
    return engine.checkTexts('texts', languages)
  })
  const named = (language) => (texts[language].title ?? '').trim() !== ''
  const nameless = said.length > 0 ? [] : Object.keys(texts).filter((each) => !named(each))
  return [
    ...skin.map((problem) => `skin: ${problem}`),
    ...said.map((problem) => `texts: ${problem}`),
    ...nameless.map((each) => `texts: ui/${each}.json: title: the name of the brand is missing`),
  ]
}

async function check(enginePath, root) {
  const { default: engine } = await import(pathToFileURL(path.resolve(enginePath)).href)
  process.chdir(root)
  const problems = problemsOf(engine)
  problems.forEach((problem) => console.error(problem))
  if (problems.length === 0) {
    console.log(`skin and texts: ok, languages: ${LANGUAGES.join(', ')}`)
  }
  return problems.length === 0 ? 0 : 1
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
const inLogo = (tag) => edit(LOGO, (text) => text.replace('</svg>', `${tag}</svg>`))

// name -> [what is planted, the whole of what the check must say]
const DEFECTS = {
  'no required color': [
    edit(COLORS, (text) => text.replace('"surface"', '"surfaces"')),
    'skin: tokens/: color.surface: a required token is missing',
  ],
  'not a color': [
    edit(COLORS, (text) => text.replace('#fafafa', 'white')),
    'skin: tokens/color.tokens.json: color.surface: not a #hex color',
  ],
  'a reference to nothing': [
    edit(COLORS, (text) => text.replace('{color.brand.primary}', '{color.brand.none}')),
    'skin: tokens/color.tokens.json: color.link: reference {color.brand.none} does not resolve',
  ],
  'no logo': [remove(LOGO), 'skin: assets/logo.svg: a required asset is missing'],
  'a script in the logo': [inLogo('<script>x()</script>'), 'skin: assets/logo.svg: has a script'],
  'an event handler in the logo': [
    inLogo('<g onload="x()"/>'),
    'skin: assets/logo.svg: has an event handler',
  ],
  'a link out of the logo': [
    inLogo('<image href="https://x.test/a.png"/>'),
    'skin: assets/logo.svg: has a link out of the file',
  ],
  'an executable file': [
    (root) => fs.chmodSync(path.join(root, LOGO), 0o755),
    'skin: assets/logo.svg: executable: a package holds no code',
  ],
  'code in the skin': [
    add('skin/look.js', 'x()\n'),
    'skin: look.js: not a file of this package: no scripts, HTML or code',
  ],
  'no manifest of the skin': [
    remove('skin/primer-package.yaml'),
    'skin: primer-package.yaml: missing',
  ],
  'no manifest of the texts': [
    remove('texts/primer-package.yaml'),
    'texts: primer-package.yaml: missing',
  ],
  'another contract': [
    edit('texts/primer-package.yaml', (text) => text.replace('1.0', '2.0')),
    'texts: primer-package.yaml: contract: 2.x: this frontend reads 1.x',
  ],
  "a language not the product's": [
    add('texts/ui/en.json', '{"title": "Muxes"}\n'),
    "texts: ui/en.json: language en is not one of the product's: ru",
  ],
  'no language': [remove('texts/ui/ru.json'), 'texts: ui/: no <language>.json'],
  'markup in a text': [
    add('texts/ui/ru.json', '{"title": "<b>Muxes</b>"}\n'),
    'texts: ui/ru.json: title: has markup: texts are plain',
  ],
  'the name under a wrong key': [
    add('texts/ui/ru.json', '{"titel": "Muxes"}\n'),
    'texts: ui/ru.json: title: the name of the brand is missing',
  ],
  'an empty name': [
    add('texts/ui/ru.json', '{"title": " "}\n'),
    'texts: ui/ru.json: title: the name of the brand is missing',
  ],
}

// The check as CI runs it: its exit code and what it says.
function run(enginePath, root) {
  const done = spawnSync(process.execPath, [HERE, enginePath, root], { encoding: 'utf8' })
  return { code: done.status, out: done.stdout.trim(), err: done.stderr.trim() }
}

function selftest(enginePath) {
  const wrong = []
  const clean = run(enginePath, ROOT)
  if (clean.code !== 0 || clean.err !== '' || clean.out === '') {
    wrong.push(`the brand itself does not pass: ${clean.err}`)
  }
  Object.entries(DEFECTS).forEach(([name, [plant, said]]) => {
    const found = temporary((root) => {
      ;['skin', 'texts'].forEach((part) =>
        fs.cpSync(path.join(ROOT, part), path.join(root, part), { recursive: true }),
      )
      plant(root)
      return run(enginePath, root)
    })
    if (found.code !== 1 || found.err !== said) {
      wrong.push(`${name}: exit ${found.code}, said ${JSON.stringify(found.err)}, not ${said}`)
    } else {
      console.log(`selftest: ${name} -> ${found.err}`)
    }
  })
  wrong.forEach((line) => console.error(`selftest: ${line}`))
  console.log(`selftest: ${Object.keys(DEFECTS).length} planted, ${wrong.length} wrong`)
  return wrong.length === 0 ? 0 : 1
}

const [enginePath, second, ...more] = process.argv.slice(2)
if (enginePath === undefined || more.length > 0) {
  console.error('usage: node ci/check.mjs <package.js> [<root> | --selftest]')
  process.exitCode = 2
} else if (second === '--selftest') {
  process.exitCode = selftest(enginePath)
} else {
  process.exitCode = await check(enginePath, second ?? ROOT)
}
