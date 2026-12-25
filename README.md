# muxes-brand

Имя, вид и все слова Muxes. Здесь их правят, и больше нигде.

## Как поправить надпись

1. Откройте [`texts/ui/ru.json`](texts/ui/ru.json) и нажмите карандаш.
2. Найдите надпись поиском по странице. Надписи стоят по разделам: строка с `//` говорит, где их видно.
3. Поменяйте текст в кавычках **справа**. Имя слева не трогайте: по нему сервис находит надпись.
4. Нажмите **Commit changes**.
5. Откройте вкладку **Actions**. Через минуту у вашей правки появится зелёная галочка. Красный крестик --
   нажмите на него: там по-русски написано, в какой строке ошибка.

Что помнить:

- `{count}` и другие слова в фигурных скобках сервис заменяет числом или датой. Их можно переставить, но не
  удалить и не переименовать.
- Кавычки внутри надписи -- «ёлочки». Прямая `"` закончит надпись раньше времени.
- В конце каждой строки, кроме последней, стоит запятая.
- Надпись -- не длиннее 500 знаков.

## Как поправить фразу ведущей

Фразы мухи-ведущей -- в файле [`texts/mc/ru.txt`](texts/mc/ru.txt), одна в строке. Правят их так же, карандашом.
Как устроены разделы и какой у мухи характер, написано в начале самого файла. Коротко:

- новая фраза -- новая строка в подходящем разделе;
- лишнюю строку можно просто удалить, но пустым раздел оставлять нельзя;
- фразы про алкоголь стоят в разделах с пометкой `drink`. Чтобы они не звучали, допишите в конец файла
  строку `[without drink]`. На лёгкой ступени остроты они не звучат и так.

## Как поправить характер ведущей

Часть реплик ведущая придумывает на ходу: их пишет языковая модель. Всё, что модель знает о ней, -- в файле
[`texts/mc/ru.md`](texts/mc/ru.md): кто она, как шутит, чего не говорит никогда и чем отличаются ступени
остроты. Правят его так же, карандашом. Строки со знаками равенства (`=== COMMON ===`) менять и удалять нельзя:
без любой части ведущая будет говорить только готовыми фразами.

## Как поправить сообщение бота

Что бот пишет гостям и хозяину -- в файле [`texts/comms/ru.yaml`](texts/comms/ru.yaml). Перед каждым
сообщением сказано, когда оно приходит. Правьте только текст в кавычках справа: `title` -- первая строка
сообщения, `body` -- остальное, `buttons` -- надписи на кнопках, до 32 знаков. Отступы слева и слова перед
двоеточием должны остаться прежними.

## Как выпустить

1. **Actions** -> слева **release** -> **Run workflow**.
2. В поле впишите новый номер, на единицу больше прежнего: после `0.2.0` -- `0.2.1`. Прежние номера --
   в **Releases**.
3. **Run workflow**. Пока последняя правка не проверена или в ней ошибка, кнопка откажет.
4. В Панели на странице сервера поставьте новый номер у `skin` и у `texts` и нажмите **Apply**.
5. Обновите страницу сервиса: надпись новая.

Добавить или убрать надпись можно только вместе с самим сервисом: скажите об этом тому, кто его пишет.

---

## For those who write the code

```
skin/primer-package.yaml      schema: 1, contract: "1.0"
skin/tokens/*.tokens.json     colors, fonts and sizes: W3C DTCG tokens
skin/assets/logo.svg          the logo
texts/primer-package.yaml     schema: 1, contract: "2.4"
texts/ui/ru.json              every text of the product: {"key": "text"}
texts/mc/ru.txt               the phrases of the fly that leads the party
texts/mc/ru.md                the book of her role: what a language model is told of her
texts/comms/ru.yaml           what the bot writes to the guests and to the host
ci/texts.json                 the languages, the keys and the placeholders of each
ci/package.js                 the module that checks a package on a server
```

- **skin** -- each token becomes a CSS custom property of the page:
  `color.brand.primary` is `--color-brand-primary`. `color.brand.primary`,
  `color.surface`, `color.text`, `font.family.base` and `assets/logo.svg` are
  required. The look is neutral for now.
- **texts** -- the product has no texts of its own, so each key of `ci/texts.json` must be
  here. A key that is not in that file is no problem: the brand goes out before the product.
  A key that begins with `//` is a note and goes nowhere. The phrases tell their own form,
  and so does the book: its parts, all of them, must be here. The letters of the bot are
  templates of `comms`, the service that sends them, in the one form `ci/package.js` tells:
  each of `letters` of `ci/texts.json`, with its placeholders and the `buttons` it has
  there, must be here.

A package is data: a script, HTML, a link out of an SVG or an executable file is
refused. A server warns of a brand that is refused and puts it on all the same, so the
check is made here: `node ci/check.mjs`, and with `--selftest` planted defects must be
refused. CI runs both on every push.

`ci/package.js` and `ci/texts.json` are copies: the product has the same files, and its CI
compares them byte for byte.

The version is the tag `vX.Y.Z`, one for both packages, and the button alone makes it. A tag
`v*` made any other way turns the workflow **tag** red.

## Where it comes from

- The form of the packages: VELO2026-app/primer-blank-brand@c40b5ff.
- The logo and the module of the check: inzoddwetrust/primer-blank@90fb12e.
- The button, `.github/release.py`, `.github/workflows/release.yml` and
  `.github/workflows/tag.yml`: VELO2026-app/velpay@283fa71, byte for byte; their
  comments speak of the repositories they came from.
