// The instance's packages of the frontend: skin and texts (contract 3
// rule 10, apply: runtime). The brand has a copy of this file, byte for byte,
// and checks itself with it (ci/ of its repository).
//
// One module, three uses:
// - nginx (njs, js_import) serves /skin.css -- the skin's W3C DTCG tokens as
//   CSS custom properties -- and /texts.json -- the texts of the page by
//   language -- from the packages the machine mounts read-only at /srv/skin
//   and /srv/texts. No skin mounted: an empty skin.css -- the page keeps its
//   built-in theme. No texts mounted: a 500, for the page has none of its own.
//   /phrases.json has the lines of the fly that leads the party, of the same
//   package: neither spoils the other.
//   A package is checked once: its answer
//   is kept in the shared dictionary ``primer`` (js_shared_dict_zone,
//   nginx/default.conf.template) by the package's root (inode, mtime). A
//   package changes only with a new container -- the machine mounts each
//   version from its own directory and recreates the service (DM-58) -- so
//   the dictionary, which lives as long as the container, never serves an
//   older package; the root's identity in the key guards a change in place;
// - the commands validate-skin <dir> and validate-texts <dir> (validate.js,
//   run by the njs CLI): the machine runs them in the new image before it
//   switches a package (primer.yaml packages.*.validate);
// - Node, in the frontend's tests and in a build that applies a package at
//   build time: the module is written in the subset njs and Node share -- no
//   for..of, spread, destructuring, default parameters, classes or regex
//   flag u.
//
// Which texts there must be is in one file, RULES in the image:
// {"languages": [<code>], "keys": {<key>: [<placeholder>]}, "letters": {<type>:
// [<placeholder>]}}. validate-texts refuses a package that is short of a text, and
// names each; a text the product does not know yet is no problem, for a brand goes
// out before the product. The form of the phrases, mc/<language>.txt, is told in the
// file itself, and so is that of the book of the role, mc/<language>.md: what a language
// model is told of the fly when it writes her lines. It is read by ``worker``
// (backend/app/mc/book.py), is never served, and here its parts alone are checked. The
// letters, comms/<language>.yaml, are what the bot writes: they go to
// the service that sends them and are never served; here they are checked alone.
//
// The machine only warns of a package that is refused, and mounts it all the
// same. So what is served is as much as can be read: a text that is missing is
// missing, the rest is there, and the log has every problem. A 500 is only for a
// package of which nothing can be read.
//
// What a package is, is in the README of the brand.

import fs from 'fs'

const SKIN_DIR = '/srv/skin'
const TEXTS_DIR = '/srv/texts'
const RULES = '/usr/local/lib/primer/texts.json'
const MANIFEST = 'primer-package.yaml'
const SKIN_MAJOR = 1
const TEXTS_MAJOR = 2
// Files and directories of a package, at most: a check reads each, so a
// package of many files would hold a worker of nginx. The published packages
// have under ten; a set of a few hundred icons still fits.
const MAX_ENTRIES = 512

const COMMON_FILES = [/^primer-package\.yaml$/, /^README\.md$/, /^LICENSE$/]
const TOKEN_FILE = /^tokens\/[a-z0-9-]+\.tokens\.json$/
const ASSET_FILE = /^assets\/(icons\/)?[a-z0-9-]+\.(svg|png)$/
const SKIN_FILES = COMMON_FILES.concat([TOKEN_FILE, ASSET_FILE])
const LANGUAGE_FILE = /^ui\/([^/]+)\.json$/
const PHRASES_FILE = /^mc\/([^/]+)\.txt$/
const BOOK_FILE = /^mc\/([^/]+)\.md$/
const LETTERS_FILE = /^comms\/([^/]+)\.yaml$/
const TEXTS_FILES = COMMON_FILES.concat([LANGUAGE_FILE, PHRASES_FILE, BOOK_FILE, LETTERS_FILE])

const REQUIRED_TOKENS = {
  'color.brand.primary': 'color',
  'color.surface': 'color',
  'color.text': 'color',
  'font.family.base': 'fontFamily',
}
const REQUIRED_ASSETS = ['assets/logo.svg']

const JSON_MAX_BYTES = 256 * 1024
const SVG_MAX_BYTES = 64 * 1024
const PNG_MAX_BYTES = 256 * 1024
const PNG_MAX_SIDE = 1024
const TEXT_MAX_CHARS = 500
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const TYPES = ['color', 'dimension', 'fontFamily', 'fontWeight', 'number']
const TOKEN_KEYS = ['$value', '$type', '$description', '$extensions', '$deprecated']
const GROUP_KEYS = ['$type', '$description', '$extensions', '$deprecated']
const NAME = /^[A-Za-z0-9_-]+$/
const REFERENCE = /^\{([^{}]+)\}$/
const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/
const DIMENSION = /^(-?[0-9]+(\.[0-9]+)?)(px|rem)$/
const FAMILY = /^[A-Za-z0-9 ._-]+$/
const GENERIC_FAMILIES = ['serif', 'sans-serif', 'monospace', 'cursive', 'system-ui']
const FONT_WEIGHTS = {
  thin: 100,
  hairline: 100,
  'extra-light': 200,
  'ultra-light': 200,
  light: 300,
  normal: 400,
  regular: 400,
  book: 400,
  medium: 500,
  'semi-bold': 600,
  'demi-bold': 600,
  bold: 700,
  'extra-bold': 800,
  'ultra-bold': 800,
  black: 900,
  heavy: 900,
  'extra-black': 950,
  'ultra-black': 950,
}
const SVG_FORBIDDEN = [
  [/<script/i, 'a script'],
  // an attribute starts after a space, a slash or a closing quote:
  // <svg onload=, <svg/onload=, <svg x="1"onload=
  [/[\s/"']on[a-z]+\s*=/i, 'an event handler'],
  [/javascript:/i, 'a javascript: address'],
  [/<foreignObject/i, 'foreignObject'],
  [/<(iframe|embed|object)/i, 'an embedded document'],
  [/<!(DOCTYPE|ENTITY)/i, 'a DOCTYPE or ENTITY'],
  // quoted or not; only a link inside the file (#id) is taken
  [/href\s*=\s*["']?\s*[^#"'\s]/i, 'a link out of the file'],
]
const TEXT_KEY = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/
// A note for whoever writes the texts: JSON has no comments.
const NOTE_KEY = /^\/\//
const PLACEHOLDER = /\{[^{}]*\}/g
// The sections of the phrases, and what may stand in one: the track that sounds, the next,
// the guest who asked for the one that sounds.
const SECTIONS = {
  track: ['{track}'],
  order: ['{track}', '{guest}'],
  between: ['{track}', '{next}'],
  near: ['{track}', '{next}'],
  after: ['{track}', '{next}'],
}
// The parts of the book, each under a line of its own, ``=== NAME ===``.
const PARTS = ['COMMON', 'ANYTIME', 'WINTER', 'SCREEN', 'LIGHT', 'HARSH']
const PART_LINE = /^=== ([A-Z]+) ===$/
const BOOK_MAX_BYTES = 64 * 1024
const MARKS = ['bold', 'winter', 'drink', 'spare']
const PHRASE_MAX_CHARS = 120
// So many of them a name of a track may take, and that of a guest.
const NAME_MAX_CHARS = 50
const GUEST_MAX_CHARS = 20
// The label of a button.
const BUTTON_MAX_CHARS = 32
// The signs that show nothing: of control, of direction, of no width.
const UNSEEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/
const LETTER = /[A-Za-z\u00c0-\u024f\u0370-\u052f]/
// A string of a JSON text, and whether it is a key.
const JSON_STRING = /"((?:[^"\\]|\\.)*)"\s*(:?)/g
// A title, a body or a button of what the bot writes, the text a whole string of JSON.
const LETTER_LINE =
  /^ {4}(title|body|buttons\.[a-z0-9_]+): ("(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*")\s*$/
const MARKUP = /<[A-Za-z/!?]/
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/

function report(problems, file, where, text) {
  problems.push(where ? `${file}: ${where}: ${text}` : `${file}: ${text}`)
}

function isDir(path) {
  try {
    return fs.statSync(path).isDirectory()
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') {
      return false
    }
    throw e
  }
}

// Every regular file of the package, relative to its root; a symlink, an
// executable file or anything that is neither a file nor a directory is a
// problem. ".git" at the root is the worktree's link, not the package's.
// ``seen`` counts files and directories: the one past MAX_ENTRIES is a
// problem, and the walk stops there.
function walk(root, rel, files, problems, seen) {
  const path = rel ? `${root}/${rel}` : root
  const entries = fs.readdirSync(path, { withFileTypes: true })
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  entries.forEach((entry) => {
    const name = rel ? `${rel}/${entry.name}` : entry.name
    if (seen.over || (!rel && entry.name === '.git')) {
      return
    }
    seen.count += 1
    if (seen.count > MAX_ENTRIES) {
      seen.over = true
      report(problems, name, '', `past ${MAX_ENTRIES} files and directories: a package is smaller`)
      return
    }
    if (entry.isSymbolicLink()) {
      report(problems, name, '', 'a symlink: a package holds files only')
    } else if (entry.isDirectory()) {
      walk(root, name, files, problems, seen)
    } else if (entry.isFile()) {
      if (fs.statSync(`${root}/${name}`).mode & 0o111) {
        report(problems, name, '', 'executable: a package holds no code')
      }
      files.push(name)
    } else {
      report(problems, name, '', 'not a regular file')
    }
  })
}

function packageFiles(dir, allowed, problems) {
  const files = []
  if (!isDir(dir)) {
    report(problems, dir, '', 'not a directory')
    return files
  }
  walk(dir, '', files, problems, { count: 0, over: false })
  files.forEach((file) => {
    if (!allowed.some((pattern) => pattern.test(file))) {
      report(problems, file, '', 'not a file of this package: no scripts, HTML or code')
    }
  })
  return files
}

// primer-package.yaml in block form: "schema: 1" and "contract: "X.Y"", X being
// ``major``.
function checkManifest(dir, files, major, problems) {
  if (files.indexOf(MANIFEST) < 0) {
    report(problems, MANIFEST, '', 'missing')
    return
  }
  const found = {}
  fs.readFileSync(`${dir}/${MANIFEST}`, 'utf8')
    .split('\n')
    .forEach((raw, index) => {
      const line = raw.replace(/\s+#.*$/, '').replace(/^#.*$/, '')
      if (line.trim() === '') {
        return
      }
      const match = /^(schema|contract):\s*(.*?)\s*$/.exec(line)
      if (match === null) {
        report(problems, MANIFEST, `line ${index + 1}`, 'only schema and contract')
        return
      }
      found[match[1]] = match[2]
    })
  if (found.schema !== '1') {
    report(problems, MANIFEST, 'schema', `must be 1, found ${found.schema}`)
  }
  const contract = /^(["']?)([0-9]+)\.([0-9]+)\1$/.exec(found.contract || '')
  if (contract === null) {
    report(problems, MANIFEST, 'contract', `must be "X.Y", found ${found.contract}`)
  } else if (Number(contract[2]) !== major) {
    report(problems, MANIFEST, 'contract', `${contract[2]}.x: this frontend reads ${major}.x`)
  }
}

// KNOWN CEILING -- a token repeated in one JSON object.
// 1. Mechanism: JSON.parse keeps the last of repeated keys, in njs and Node
//    alike; a token written twice takes its last value, silently. (A text
//    written twice is refused: ``repeated``.)
// 2. Status: acknowledged by design.
// 3. Task: none -- a repeated key changes nothing but which of two values the
//    package's own author wrote wins; no value of the instance, no code.
// 4. Trigger: a package whose look is not what its author meant
//    because a key is repeated.
// 5. Fix: a scan of the JSON text for repeated keys per object before
//    JSON.parse, each named with its file and path.
// 6. Rejected: a JSON parser of our own instead of JSON.parse -- a second
//    parser to keep in step with njs and Node for one case.
function readJson(dir, file, problems) {
  const path = `${dir}/${file}`
  if (fs.statSync(path).size > JSON_MAX_BYTES) {
    report(problems, file, '', `larger than ${JSON_MAX_BYTES} bytes`)
    return null
  }
  try {
    return JSON.parse(fs.readFileSync(path, 'utf8'))
  } catch (e) {
    report(problems, file, '', `not JSON: ${e.message}`)
    return null
  }
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// The tokens of one file into ``tokens`` by dotted path: {file, type, value}.
function collect(node, file, path, inherited, tokens, problems) {
  const isToken = Object.prototype.hasOwnProperty.call(node, '$value')
  const allowed = isToken ? TOKEN_KEYS : GROUP_KEYS
  const where = path.join('.')
  Object.keys(node).forEach((key) => {
    if (key.charAt(0) === '$' && allowed.indexOf(key) < 0) {
      report(problems, file, where || '(root)', `${key} is not supported`)
    }
  })
  let type = inherited
  if (Object.prototype.hasOwnProperty.call(node, '$type')) {
    type = node.$type
    if (TYPES.indexOf(type) < 0) {
      report(problems, file, where || '(root)', `$type ${type} is not supported`)
      return
    }
  }
  if (isToken) {
    if (tokens[where] !== undefined) {
      report(problems, file, where, `also in ${tokens[where].file}`)
      return
    }
    tokens[where] = { file: file, type: type, value: node.$value }
    return
  }
  Object.keys(node).forEach((key) => {
    if (key.charAt(0) === '$') {
      return
    }
    const name = path.concat([key]).join('.')
    if (!NAME.test(key)) {
      report(problems, file, name, 'a name of letters, digits, _ and - only')
    } else if (!isObject(node[key])) {
      report(problems, file, name, 'neither a token ($value) nor a group')
    } else {
      collect(node[key], file, path.concat([key]), type, tokens, problems)
    }
  })
}

function hex2(n) {
  const text = Math.round(n * 255).toString(16)
  return text.length === 1 ? `0${text}` : text
}

function unitNumber(value) {
  return typeof value === 'number' && isFinite(value) && value >= 0 && value <= 1
}

// The CSS text of a literal value of ``type``, or a problem (a string).
function literal(type, value) {
  if (type === 'color') {
    if (typeof value === 'string') {
      return HEX.test(value) ? { css: value.toLowerCase() } : { problem: `not a #hex color` }
    }
    if (
      isObject(value) &&
      value.colorSpace === 'srgb' &&
      Array.isArray(value.components) &&
      value.components.length === 3 &&
      value.components.every(unitNumber) &&
      (value.alpha === undefined || unitNumber(value.alpha))
    ) {
      const alpha = value.alpha === undefined || value.alpha === 1 ? '' : hex2(value.alpha)
      return { css: `#${value.components.map(hex2).join('')}${alpha}` }
    }
    return { problem: 'not a color: #hex, or srgb components in 0..1' }
  }
  if (type === 'dimension') {
    if (typeof value === 'string' && DIMENSION.test(value)) {
      return { css: value }
    }
    if (
      isObject(value) &&
      typeof value.value === 'number' &&
      isFinite(value.value) &&
      (value.unit === 'px' || value.unit === 'rem')
    ) {
      return { css: `${value.value}${value.unit}` }
    }
    return { problem: 'not a dimension in px or rem' }
  }
  if (type === 'fontFamily') {
    const names = typeof value === 'string' ? [value] : value
    if (!Array.isArray(names) || names.length === 0) {
      return { problem: 'not a font family name or a list of them' }
    }
    if (!names.every((name) => typeof name === 'string' && FAMILY.test(name))) {
      return { problem: 'a font family name of letters, digits, spaces, . _ - only' }
    }
    return {
      css: names
        .map((name) => (GENERIC_FAMILIES.indexOf(name) >= 0 ? name : `"${name}"`))
        .join(', '),
    }
  }
  if (type === 'fontWeight') {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1000) {
      return { css: String(value) }
    }
    if (typeof value === 'string' && FONT_WEIGHTS[value] !== undefined) {
      return { css: String(FONT_WEIGHTS[value]) }
    }
    return { problem: 'not a font weight: 1..1000 or a DTCG keyword' }
  }
  if (type === 'number') {
    return typeof value === 'number' && isFinite(value)
      ? { css: String(value) }
      : { problem: 'not a number' }
  }
  return { problem: 'has no $type, its own or its group' }
}

// Resolve every token to {type, css}; references ({a.b}) are followed to a
// literal, a cycle or an unknown token is a problem of the token that has it.
function resolveAll(tokens, problems) {
  const resolved = {}
  function resolve(path, trail) {
    if (resolved[path] !== undefined) {
      return resolved[path]
    }
    const token = tokens[path]
    let result = null
    const reference = typeof token.value === 'string' ? REFERENCE.exec(token.value) : null
    if (reference !== null) {
      const target = reference[1]
      if (tokens[target] === undefined) {
        report(problems, token.file, path, `reference ${token.value} does not resolve`)
      } else if (trail.indexOf(target) >= 0) {
        report(problems, token.file, path, `reference ${token.value} is a cycle`)
      } else {
        const found = resolve(target, trail.concat([target]))
        if (found !== null) {
          if (token.type !== undefined && token.type !== found.type) {
            report(problems, token.file, path, `$type ${token.type}, its reference ${found.type}`)
          } else {
            result = found
          }
        }
      }
    } else {
      const css = literal(token.type, token.value)
      if (css.problem !== undefined) {
        report(problems, token.file, path, css.problem)
      } else {
        result = { type: token.type, css: css.css }
      }
    }
    resolved[path] = result
    return result
  }
  Object.keys(tokens)
    .sort()
    .forEach((path) => resolve(path, [path]))
  return resolved
}

function checkSvg(dir, file, problems) {
  const path = `${dir}/${file}`
  if (fs.statSync(path).size > SVG_MAX_BYTES) {
    report(problems, file, '', `larger than ${SVG_MAX_BYTES} bytes`)
    return
  }
  const text = fs.readFileSync(path, 'utf8')
  const start = text.replace(/^\uFEFF?\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*/, '')
  if (!/^<svg[\s>]/.test(start)) {
    report(problems, file, '', 'not an SVG image')
    return
  }
  SVG_FORBIDDEN.forEach((rule) => {
    if (rule[0].test(text)) {
      report(problems, file, '', `has ${rule[1]}`)
    }
  })
}

function checkPng(dir, file, problems) {
  const path = `${dir}/${file}`
  if (fs.statSync(path).size > PNG_MAX_BYTES) {
    report(problems, file, '', `larger than ${PNG_MAX_BYTES} bytes`)
    return
  }
  const bytes = fs.readFileSync(path)
  if (bytes.length < 24 || !PNG_MAGIC.every((byte, index) => bytes[index] === byte)) {
    report(problems, file, '', 'not a PNG image')
    return
  }
  function side(at) {
    return ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0
  }
  if (side(16) > PNG_MAX_SIDE || side(20) > PNG_MAX_SIDE) {
    report(problems, file, '', `wider or taller than ${PNG_MAX_SIDE} px`)
  }
}

function cssName(path) {
  return `--${path.split('.').join('-')}`
}

// The skin at ``dir``: {problems, css}. ``css`` is the :root block of every
// token and asset, in path order; it is meant only when there is no problem.
function checkSkin(dir) {
  const problems = []
  const files = packageFiles(dir, SKIN_FILES, problems)
  checkManifest(dir, files, SKIN_MAJOR, problems)
  const tokens = {}
  const tokenFiles = files.filter((file) => TOKEN_FILE.test(file))
  if (tokenFiles.length === 0) {
    report(problems, 'tokens/', '', 'no *.tokens.json')
  }
  tokenFiles.forEach((file) => {
    const tree = readJson(dir, file, problems)
    if (tree === null) {
      return
    }
    if (!isObject(tree)) {
      report(problems, file, '', 'not a group of tokens')
      return
    }
    collect(tree, file, [], undefined, tokens, problems)
  })
  const resolved = resolveAll(tokens, problems)
  Object.keys(REQUIRED_TOKENS).forEach((path) => {
    if (tokens[path] === undefined) {
      report(problems, 'tokens/', path, 'a required token is missing')
    } else if (resolved[path] !== null && resolved[path].type !== REQUIRED_TOKENS[path]) {
      report(problems, tokens[path].file, path, `must be of $type ${REQUIRED_TOKENS[path]}`)
    }
  })
  const assets = files.filter((file) => ASSET_FILE.test(file))
  REQUIRED_ASSETS.forEach((file) => {
    if (assets.indexOf(file) < 0) {
      report(problems, file, '', 'a required asset is missing')
    }
  })
  assets.forEach((file) => {
    if (/\.svg$/.test(file)) {
      checkSvg(dir, file, problems)
    } else {
      checkPng(dir, file, problems)
    }
  })
  const names = {}
  const lines = []
  Object.keys(resolved)
    .sort()
    .forEach((path) => {
      const name = cssName(path)
      if (names[name] !== undefined) {
        report(problems, tokens[path].file, path, `${name} is also ${names[name]}`)
        return
      }
      names[name] = path
      if (resolved[path] !== null) {
        lines.push(`  ${name}: ${resolved[path].css};`)
      }
    })
  assets.forEach((file) => {
    const name = file
      .replace(/^assets\//, '--asset-')
      .replace(/^--asset-icons\//, '--asset-icon-')
      .replace(/\.(svg|png)$/, '')
    if (names[name] !== undefined) {
      report(problems, file, '', `${name} is also ${names[name]}`)
      return
    }
    names[name] = file
    lines.push(`  ${name}: url("/skin/${file}");`)
  })
  return { problems: problems, css: `:root {\n${lines.join('\n')}\n}\n` }
}

// The keys that stand twice in the flat JSON object ``text``. Strings are taken one
// after another, so what is inside one is never taken for a key.
function repeated(text) {
  const seen = {}
  const twice = []
  let found = JSON_STRING.exec(text)
  while (found !== null) {
    const key = `/${found[1]}`
    if (found[2] === ':') {
      if (seen[key] === 1) {
        twice.push(found[1])
      }
      seen[key] = (seen[key] || 0) + 1
    }
    found = JSON_STRING.exec(text)
  }
  return twice
}

// The placeholders of ``text``, each once, sorted: "{count}".
function placeholders(text) {
  return (text.match(PLACEHOLDER) || []).filter((each, at, all) => all.indexOf(each) === at).sort()
}

// The texts of one language by ``keys``: those that can be shown, in the order of
// their names; null when the file is no object of texts. A text with a problem of
// its words alone is given all the same: the page shows it as text.
function checkStrings(dir, file, keys, problems) {
  const strings = readJson(dir, file, problems)
  if (strings === null) {
    return null
  }
  if (!isObject(strings)) {
    report(problems, file, '', 'not an object of texts')
    return null
  }
  repeated(fs.readFileSync(`${dir}/${file}`, 'utf8')).forEach((key) => {
    report(problems, file, key, 'is there twice')
  })
  const texts = {}
  Object.keys(strings)
    .sort()
    .forEach((key) => {
      const value = strings[key]
      if (typeof value !== 'string') {
        report(problems, file, key, 'not a string')
        return
      }
      if (NOTE_KEY.test(key)) {
        return
      }
      if (!TEXT_KEY.test(key)) {
        report(problems, file, key, 'a key of a-z, 0-9, _ and dots only')
        return
      }
      if (value.trim() === '') {
        report(problems, file, key, 'is empty')
        return
      }
      if (value.length > TEXT_MAX_CHARS) {
        report(problems, file, key, `longer than ${TEXT_MAX_CHARS} characters`)
      }
      if (MARKUP.test(value)) {
        report(problems, file, key, 'has markup: texts are plain')
      }
      if (CONTROL.test(value)) {
        report(problems, file, key, 'has a control character')
      }
      if (Object.prototype.hasOwnProperty.call(keys, key)) {
        const wanted = keys[key].map((name) => `{${name}}`)
        const given = placeholders(value)
        wanted.forEach((each) => {
          if (given.indexOf(each) < 0) {
            report(problems, file, key, `has no ${each}`)
          }
        })
        given.forEach((each) => {
          if (wanted.indexOf(each) < 0) {
            report(problems, file, key, `${each} is nothing here`)
          }
        })
      }
      texts[key] = value
    })
  Object.keys(keys).forEach((key) => {
    if (!Object.prototype.hasOwnProperty.call(strings, key)) {
      report(problems, file, key, 'is missing')
    }
  })
  return texts
}

// What is wrong with a phrase of ``section``; '' -- nothing.
function phraseProblem(line, section) {
  const given = line.match(PLACEHOLDER) || []
  const words = line.replace(PLACEHOLDER, '')
  const strange = given.filter((each) => SECTIONS[section].indexOf(each) < 0)
  if (strange.length > 0) {
    return `${strange[0]} is nothing here`
  }
  if (/[{}]/.test(words)) {
    return 'has a brace without its pair'
  }
  if (UNSEEN.test(words)) {
    return 'has a control character'
  }
  if (MARKUP.test(words)) {
    return 'has markup: texts are plain'
  }
  if (!LETTER.test(words)) {
    return 'has no word'
  }
  if (section === 'order' && given.indexOf('{guest}') < 0) {
    return 'has no {guest}'
  }
  const names = given.map((each) => (each === '{guest}' ? GUEST_MAX_CHARS : NAME_MAX_CHARS))
  if (names.reduce((sum, each) => sum + each, words.length) > PHRASE_MAX_CHARS) {
    return `longer than ${PHRASE_MAX_CHARS} characters`
  }
  return ''
}

// The phrases of one language: {untitled, all: [{section, line, bold, winter, drink,
// spare}]}. A
// bad line is a problem and is passed by, the others are given.
function checkPhrases(dir, file, problems) {
  const path = `${dir}/${file}`
  const phrases = { untitled: '', all: [] }
  if (fs.statSync(path).size > JSON_MAX_BYTES) {
    report(problems, file, '', `larger than ${JSON_MAX_BYTES} bytes`)
    return phrases
  }
  const without = []
  const seen = {}
  let all = []
  let section = ''
  let marks = []
  fs.readFileSync(path, 'utf8')
    .split(/\r\n|\r|\n/)
    .forEach((raw, index) => {
      const line = raw.replace(/^\ufeff/, '').trim()
      const where = `line ${index + 1}`
      if (line === '' || line.charAt(0) === '#') {
        return
      }
      if (line.charAt(0) === '[') {
        const head = /^\[([a-z ]+)\]$/.exec(line)
        const words = head === null ? [''] : head[1].trim().split(/ +/)
        const known = words.slice(1).every((mark) => MARKS.indexOf(mark) >= 0)
        section = words[0]
        marks = words.slice(1)
        if (section === 'without' && known) {
          marks.forEach((mark) => without.push(mark))
        } else if (
          !(known && SECTIONS[section] !== undefined) &&
          !(section === 'untitled' && marks.length === 0)
        ) {
          report(problems, file, where, `${line} is no section`)
          section = '?' // what is under it is not named one by one
        }
        return
      }
      if (section === '?') {
        return
      }
      if (section === '' || section === 'without') {
        report(problems, file, where, 'is in no section')
        return
      }
      if (section === 'untitled') {
        if (phrases.untitled !== '') {
          report(problems, file, where, '[untitled] has one line')
        } else if (line.length > NAME_MAX_CHARS) {
          report(problems, file, where, `longer than ${NAME_MAX_CHARS} characters`)
        } else if (/[{}]/.test(line) || UNSEEN.test(line) || MARKUP.test(line)) {
          report(problems, file, where, 'a word alone, with no sign in it')
        } else {
          phrases.untitled = line
        }
        return
      }
      const problem = seen[`/${line}`] === 1 ? 'is there twice' : phraseProblem(line, section)
      seen[`/${line}`] = 1
      if (problem !== '') {
        report(problems, file, where, problem)
        return
      }
      all.push({ section: section, line: line, marks: marks })
    })
  all = all.filter((each) => !each.marks.some((mark) => without.indexOf(mark) >= 0))
  Object.keys(SECTIONS).forEach((name) => {
    const own = all.filter((each) => each.section === name)
    if (!own.some((each) => each.marks.indexOf('spare') < 0)) {
      report(problems, file, '', `[${name}] has no phrase`)
    }
    if (!own.some((each) => each.marks.indexOf('spare') >= 0)) {
      report(problems, file, '', `[${name} spare] has no phrase`)
    }
  })
  if (phrases.untitled === '') {
    report(problems, file, '', '[untitled] has no phrase')
  }
  phrases.all = all.map((each) => ({
    section: each.section,
    line: each.line,
    bold: each.marks.indexOf('bold') >= 0,
    winter: each.marks.indexOf('winter') >= 0,
    drink: each.marks.indexOf('drink') >= 0,
    spare: each.marks.indexOf('spare') >= 0,
  }))
  return phrases
}

// The book of the role: every part there is, once, with something in it. What stands above
// the first is for whoever reads the file.
function checkBook(dir, file, problems) {
  const path = `${dir}/${file}`
  if (fs.statSync(path).size > BOOK_MAX_BYTES) {
    report(problems, file, '', `larger than ${BOOK_MAX_BYTES} bytes`)
    return
  }
  const found = {}
  let part = ''
  fs.readFileSync(path, 'utf8')
    .split(/\r\n|\r|\n/)
    .forEach((line, index) => {
      const where = `line ${index + 1}`
      if (CONTROL.test(line)) {
        report(problems, file, where, 'has a control character')
      }
      if (/^\s*={3}/.test(line)) {
        const head = PART_LINE.exec(line)
        part = head === null ? '' : head[1]
        if (PARTS.indexOf(part) < 0) {
          report(problems, file, where, `${line} is no part of the book`)
        } else if (found[part] !== undefined) {
          report(problems, file, where, 'is there twice')
        } else {
          found[part] = ''
        }
        return
      }
      if (found[part] !== undefined) {
        found[part] += line.trim()
      }
    })
  PARTS.forEach((name) => {
    if (found[name] === undefined || found[name] === '') {
      report(problems, file, '', `the part ${name} is missing`)
    }
  })
}

// What the bot writes, in one language: a type, its channel, a title and a body, each
// on a line of its own, the text in the quotes of JSON:
//
//   guest.welcome:
//     telegram:
//       title: "..."
//       body: "..."
//       buttons.yes: "..."
//
// ``buttons`` -- the names of those each letter has; a label is plain and has no
// placeholder.
//
// YAML has more ways to say the same; a file somebody edits by hand has this one, so a
// slip is named by its line. The letter is sent as HTML: its signs are not for a text.
function checkLetters(dir, file, letters, buttons, problems) {
  const path = `${dir}/${file}`
  if (fs.statSync(path).size > JSON_MAX_BYTES) {
    report(problems, file, '', `larger than ${JSON_MAX_BYTES} bytes`)
    return
  }
  const found = {}
  let type = ''
  let inside = false
  fs.readFileSync(path, 'utf8')
    .split(/\r\n|\r|\n/)
    .forEach((line, index) => {
      const where = `line ${index + 1}`
      if (/^\s*(#.*)?$/.test(line)) {
        return
      }
      const head = /^([a-z][a-z0-9_.]*):\s*$/.exec(line)
      if (head !== null) {
        type = head[1]
        inside = false
        if (found[type] !== undefined) {
          report(problems, file, where, 'is there twice')
        }
        found[type] = { where: where }
        return
      }
      if (type !== '' && !inside && /^ {2}telegram:\s*$/.test(line)) {
        inside = true
        return
      }
      const field = inside ? LETTER_LINE.exec(line) : null
      if (field === null) {
        report(problems, file, where, 'is no line of a letter')
        return
      }
      const text = JSON.parse(field[2])
      const most = field[1].indexOf('buttons.') === 0 ? BUTTON_MAX_CHARS : TEXT_MAX_CHARS
      if (found[type][field[1]] !== undefined) {
        report(problems, file, where, 'is there twice')
      } else if (text.trim() === '') {
        report(problems, file, where, 'is empty')
      } else if (text.length > most) {
        report(problems, file, where, `longer than ${most} characters`)
      } else if (/[<>&]/.test(text)) {
        report(problems, file, where, 'has a sign of markup')
      } else if (CONTROL.test(text)) {
        report(problems, file, where, 'has a control character')
      } else if (/[{}]/.test(text.replace(PLACEHOLDER, ''))) {
        report(problems, file, where, 'has a brace without its pair')
      } else if (most === BUTTON_MAX_CHARS && placeholders(text).length > 0) {
        report(problems, file, where, `${placeholders(text)[0]} is nothing here`)
      }
      found[type][field[1]] = text || ' '
    })
  Object.keys(letters).forEach((name) => {
    const letter = found[name]
    if (letter === undefined) {
      report(problems, file, name, 'is missing')
      return
    }
    const labels = (buttons[name] || []).map((each) => `buttons.${each}`)
    const parts = ['title', 'body'].concat(labels)
    parts.forEach((part) => {
      if (letter[part] === undefined) {
        report(problems, file, letter.where, `has no line ${part}`)
      }
    })
    Object.keys(letter).forEach((part) => {
      if (part !== 'where' && parts.indexOf(part) < 0) {
        report(problems, file, letter.where, `line ${part} is nothing here`)
      }
    })
    const wanted = letters[name].map((each) => `{${each}}`)
    const given = placeholders((letter.title || '') + (letter.body || ''))
    wanted.forEach((each) => {
      if (given.indexOf(each) < 0) {
        report(problems, file, letter.where, `has no ${each}`)
      }
    })
    given.forEach((each) => {
      if (wanted.indexOf(each) < 0) {
        report(problems, file, letter.where, `${each} is nothing here`)
      }
    })
  })
}

// The texts at ``dir`` by the file ``rules`` (RULES when not given): {problems,
// texts, phrases} -- ui/<language>.json and mc/<language>.txt of every language of
// the product, each by language; mc/<language>.md and comms/<language>.yaml are there,
// and in order. ``texts`` and ``phrases`` have those that could be read, none in a
// package of another contract.
function checkTexts(dir, rules) {
  const wanted = JSON.parse(fs.readFileSync(rules === undefined ? RULES : rules, 'utf8'))
  const problems = []
  const files = packageFiles(dir, TEXTS_FILES, problems)
  const before = problems.length
  checkManifest(dir, files, TEXTS_MAJOR, problems)
  const ours = problems.length === before
  const texts = {}
  const phrases = {}
  files
    .filter((file) => file.indexOf('/') > 0 && TEXTS_FILES.some((form) => form.test(file)))
    .forEach((file) => {
      const language = (LANGUAGE_FILE.exec(file) ||
        PHRASES_FILE.exec(file) ||
        BOOK_FILE.exec(file) ||
        LETTERS_FILE.exec(file))[1]
      if (wanted.languages.indexOf(language) < 0) {
        const have = wanted.languages.join(', ')
        report(problems, file, '', `language ${language} is not one of the product's: ${have}`)
        return
      }
      if (BOOK_FILE.test(file)) {
        checkBook(dir, file, problems)
        return
      }
      if (LETTERS_FILE.test(file)) {
        checkLetters(dir, file, wanted.letters, wanted.buttons, problems)
        return
      }
      if (PHRASES_FILE.test(file)) {
        const lines = checkPhrases(dir, file, problems)
        if (ours && lines.all.length > 0) {
          phrases[language] = lines
        }
        return
      }
      const strings = checkStrings(dir, file, wanted.keys, problems)
      if (ours && strings !== null) {
        texts[language] = strings
      }
    })
  wanted.languages.forEach((language) => {
    ;['ui/LANG.json', 'mc/LANG.txt', 'mc/LANG.md', 'comms/LANG.yaml'].forEach((form) => {
      const file = form.replace('LANG', language)
      if (files.indexOf(file) < 0) {
        report(problems, file, '', 'missing')
      }
    })
  })
  return { problems: problems, texts: texts, phrases: phrases }
}

function answer(r, status, type, body) {
  r.headersOut['Content-Type'] = type
  r.return(status, body)
}

// The answer for the package of ``slot`` at ``dir``: from ``cache`` when it
// has one for this package, else ``compute()``, then kept there. ``cache`` --
// get(key) and set(key, value) of strings, as nginx's shared dictionary; none
// -- computed every time. An answer: {status, type, body, error}; ``error``
// is logged with every answer it comes with, kept or not.
function cachedAnswer(cache, slot, dir, compute) {
  if (cache === undefined) {
    return compute()
  }
  const root = fs.statSync(dir)
  const key = `${slot}:${root.ino}:${root.mtimeMs}`
  const kept = cache.get(key)
  if (kept !== undefined) {
    return JSON.parse(kept)
  }
  const computed = compute()
  cache.set(key, JSON.stringify(computed))
  return computed
}

function send(r, given) {
  if (given.error) {
    r.error(given.error)
  }
  answer(r, given.status, given.type, given.body)
}

function skinAnswer(dir) {
  const skin = checkSkin(dir)
  if (skin.problems.length > 0) {
    return {
      status: 500,
      type: 'text/plain; charset=utf-8',
      body: 'the skin package is invalid\n',
      error: `skin package: ${skin.problems.join('; ')}`,
    }
  }
  return { status: 200, type: 'text/css; charset=utf-8', body: skin.css, error: '' }
}

// ``part`` of the texts package, 'texts' or 'phrases': what can be shown of it, whatever
// is wrong with the rest; 500 -- there is nothing.
function textsAnswer(dir, rules, part) {
  const found = checkTexts(dir, rules)
  const error = found.problems.length > 0 ? `texts package: ${found.problems.join('; ')}` : ''
  if (Object.keys(found[part]).length === 0) {
    return {
      status: 500,
      type: 'text/plain; charset=utf-8',
      body: `there are no ${part} in the texts package\n`,
      error: error,
    }
  }
  return { status: 200, type: 'application/json', body: JSON.stringify(found[part]), error: error }
}

// GET /skin.css: the skin at ``dir``, or none -- the built-in theme.
// ``cache`` -- as cachedAnswer.
function serveSkin(r, dir, cache) {
  if (!isDir(dir)) {
    answer(r, 200, 'text/css; charset=utf-8', '/* no skin package: the built-in theme */\n')
    return
  }
  send(
    r,
    cachedAnswer(cache, 'skin', dir, () => skinAnswer(dir)),
  )
}

function servePart(r, dir, rules, cache, part) {
  if (!isDir(dir)) {
    r.error(`texts package: ${dir}: not a directory`)
    answer(r, 500, 'text/plain; charset=utf-8', 'there is no texts package\n')
    return
  }
  send(
    r,
    cachedAnswer(cache, part, dir, () => textsAnswer(dir, rules, part)),
  )
}

// GET /texts.json and GET /phrases.json: the texts and the phrases at ``dir`` by
// language. ``rules`` -- as checkTexts; ``cache`` -- as cachedAnswer.
function serveTexts(r, dir, rules, cache) {
  servePart(r, dir, rules, cache, 'texts')
}

function servePhrases(r, dir, rules, cache) {
  servePart(r, dir, rules, cache, 'phrases')
}

// nginx (js_content): the packages where the machine mounts them, each
// checked once (ngx.shared.primer, nginx/default.conf.template).
function skinCss(r) {
  serveSkin(r, SKIN_DIR, ngx.shared.primer)
}

function textsJson(r) {
  serveTexts(r, TEXTS_DIR, undefined, ngx.shared.primer)
}

function phrasesJson(r) {
  servePhrases(r, TEXTS_DIR, undefined, ngx.shared.primer)
}

export default {
  checkSkin,
  checkTexts,
  serveSkin,
  serveTexts,
  servePhrases,
  skinCss,
  textsJson,
  phrasesJson,
}
