#import "@preview/colorful-boxes:1.4.3": colorbox
#import "@preview/meander:0.4.4"

#let strings = (
  en: (note: "Note", task: "Task"),
  nb: (note: "Merk", task: "Oppgave"),
)

#let localized-string(key) = context {
  let lang = text.lang
  let dict = strings.at(lang, default: strings.en)
  dict.at(key)
}

#let themes = (
  default: (
    page-fill: white,
    text-fill: black,
    muted-fill: rgb("#666666"),
    ext-link-fill: blue,
    code-block-fill: luma(245),
    code-block-stroke: luma(200),
    inline-code-fill: rgb("#b31d28"),
    rule-stroke: 0.5pt + luma(180),
    note-box: "blue",
    task-box: "green",
    raw-theme: auto,
  ),
  gruvbox-dark: (
    page-fill: rgb("#282828"),
    text-fill: rgb("#ebdbb2"),
    muted-fill: rgb("#a89984"),
    ext-link-fill: rgb("#83a598"),
    code-block-fill: rgb("#3c3836"),
    code-block-stroke: rgb("#504945"),
    inline-code-fill: rgb("#fe8019"),
    rule-stroke: 0.5pt + rgb("#504945"),
    note-box: (
      fill: color.mix((rgb("#458588"), 15%), (rgb("#282828"), 85%)),
      stroke: rgb("#458588"),
      title: rgb("#83a598"),
    ),
    task-box: (
      fill: color.mix((rgb("#98971a"), 15%), (rgb("#282828"), 85%)),
      stroke: rgb("#98971a"),
      title: rgb("#b8bb26"),
    ),
    raw-theme: "gruvboxDark.tmTheme", // taken from https://github.com/arsmoriendy/typst-gruvy/blob/master/gruvboxDark.tmTheme
  ),
)

#let active-theme = state("theme", themes.default)

#let note(body) = context {
  let t = active-theme.get()
  block(breakable: false, above: 8pt, below: 8pt)[#colorbox(
    title: localized-string("note"),
    color: t.note-box,
    {
      set text(fill: t.text-fill)
      body
    },
  )]
}

#let task(body) = context {
  let t = active-theme.get()
  block(breakable: false)[#colorbox(
    title: localized-string("task"),
    color: t.task-box,
    {
      set text(fill: t.text-fill)
      body
    },
  )]
}

#let Unit(u) = [$upright(#u)$]
#let unit(u) = [$thin Unit(#u)$]
#let pm = sym.plus.minus
#let ans(x) = math.underline(math.underline(x))

#let note-document(meta, body) = {
  let meta-final = (
    id: meta.at("id"),
    title: meta.at("title", default: "Untitled"),
    author: meta.at("author", default: none),
    date: meta.at("date", default: none),
    lang: meta.at("lang", default: "en"),
    aliases: meta.at("aliases", default: ()),
    tags: meta.at("tags", default: ()),
  )

  let preview = sys.inputs.at("preview", default: "") == "1"
  // TODO revert default
  let colorscheme = sys.inputs.at("colorScheme", default: "default")
  let t = themes.at(colorscheme, default: themes.default)
  active-theme.update(t)

  set text(
    font: "DejaVu Sans",
    size: 9pt,
    lang: meta-final.lang,
    fill: t.text-fill,
  )

  set par(spacing: 2.0em, leading: 0.75em)
  show heading: set block(below: 1.2em)
  show bibliography: set par(spacing: 1.4em)

  set page(
    paper: "a4",
    fill: t.page-fill,
  )

  set line(stroke: t.text-fill)

  show link: it => {
    if type(it.dest) == str {
      // External links
      underline(text(fill: t.ext-link-fill, it))
    } else {
      // Local links
      strong(it)
    }
  }
  show ref: it => {
    let el = it.element
    if el.func() == heading {
      let num = if el.numbering != none {
        numbering(el.numbering, ..counter(heading).at(el.location())) + " "
      }
      link(el.location(), strong(num + el.body))
    } else if el.func() == figure {
      strong(it)
    } else {
      it
    }
  }
  show cite: set text(fill: t.muted-fill, size: 8pt)

  show raw: set text(font: "JetBrainsMono NF")
  set raw(theme: t.raw-theme)
  show raw.where(block: true): x => block(
    fill: t.code-block-fill,
    stroke: 1pt + t.code-block-stroke,
    inset: 10pt,
    radius: 4pt,
    width: 100%,
    above: 16pt,
    below: 16pt,
    {
      set par(
        hanging-indent: 1.5em,
        leading: 0.6em,
      )
      x
    },
  )
  show raw.where(block: false): x => (
    text(weight: "bold", fill: t.inline-code-fill, x)
  )

  let content = [
    #align(center)[
      #stack(
        spacing: 1.5em,
        text(size: 14pt, weight: "bold")[#meta-final.title],
        text(size: 10pt)[#meta-final.author],
        text(size: 8pt)[#meta-final.date],
      )
    ]

    #body
  ]

  let meta-tag = [
    #metadata(meta-final) <note-meta>
    #context [
      #metadata(counter(page).final().first()) <page-count>
    ]
  ]

  if preview {
    set page(
      height: auto,
      margin: 1cm,
    )

    meta-tag
    content
  } else {
    set page(
      margin: (top: 4cm, bottom: 4cm, left: 1.5cm, right: 1.5cm),
      header: {
        grid(
          columns: (1fr, auto),
          meta-final.title, align(right)[#meta-final.author],
        )
        line(length: 100%)
      },
      footer: context {
        line(length: 100%)
        grid(
          columns: (1fr, auto),
          [#meta-final.date],
          align(right)[#counter(page).display("1/1", both: true)],
        )
      },
    )

    meta-tag
    content
  }
}
