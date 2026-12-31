#import "@preview/lovelace:0.3.1": *
#import "@preview/colorful-boxes:1.4.3": colorbox
#import "@preview/meander:0.4.4"
#import "@preview/datehog:0.1.1": parse as parse-date, to-iso, to-typst-datetime

#let strings = (
  en: (note: "Note", task: "Task", preview: "Preview"),
  nb: (note: "Merk", task: "Oppgave", preview: "Forhåndsvisning"),
)

#let localized-string(key) = context {
  let lang = text.lang
  let dict = strings.at(lang, default: strings.en)
  dict.at(key)
}

#let preview-state = state(
  "preview",
  sys.inputs.at("preview", default: "") == "1",
)

#let themes = (
  light: (
    page-fill: white,
    text-fill: black,
    muted-fill: rgb("#666666"),
    ext-link-fill: blue,
    code-block-fill: luma(245),
    code-block-stroke: luma(200),
    inline-code-fill: rgb("#b31d28"),
    rule-stroke: 0.5pt + luma(180),
    blue-box: "blue",
    green-box: "green",
    yellow-box: (
      fill: color.mix((rgb("#eab308"), 12%), (white, 88%)),
      stroke: rgb("#ca8a04"),
      title: rgb("#a16207"),
    ),
    orange-box: (
      fill: color.mix((rgb("#f97316"), 12%), (white, 88%)),
      stroke: rgb("#ea580c"),
      title: rgb("#c2410c"),
    ),
    gray-box: (
      fill: color.mix((rgb("#6b7280"), 12%), (white, 88%)),
      stroke: rgb("#6b7280"),
      title: rgb("#4b5563"),
    ),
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
    blue-box: (
      fill: color.mix((rgb("#458588"), 15%), (rgb("#282828"), 85%)),
      stroke: rgb("#458588"),
      title: rgb("#83a598"),
    ),
    green-box: (
      fill: color.mix((rgb("#98971a"), 15%), (rgb("#282828"), 85%)),
      stroke: rgb("#98971a"),
      title: rgb("#b8bb26"),
    ),
    yellow-box: (
      fill: color.mix((rgb("#d79921"), 15%), (rgb("#282828"), 85%)),
      stroke: rgb("#d79921"),
      title: rgb("#fabd2f"),
    ),
    orange-box: (
      fill: color.mix((rgb("#d65d0e"), 15%), (rgb("#282828"), 85%)),
      stroke: rgb("#d65d0e"),
      title: rgb("#fe8019"),
    ),
    gray-box: (
      fill: color.mix((rgb("#928374"), 15%), (rgb("#282828"), 85%)),
      stroke: rgb("#928374"),
      title: rgb("#a89984"),
    ),
    raw-theme: "gruvboxDark.tmTheme", // taken from https://github.com/arsmoriendy/typst-gruvy/blob/master/gruvboxDark.tmTheme
  ),
)

#let active-theme = state("theme", themes.light)

#let colorbox-block = block.with(breakable: false, above: 8pt, below: 8pt)

#let note(body) = context {
  let t = active-theme.get()
  colorbox-block(colorbox(
    title: localized-string("note"),
    color: t.blue-box,
    {
      set text(fill: t.text-fill)
      body
    },
  ))
}

#let task(body) = context {
  let t = active-theme.get()
  colorbox-block(colorbox(
    title: localized-string("task"),
    color: t.green-box,
    {
      set text(fill: t.text-fill)
      body
    },
  ))
}

#let preview(body) = context {
  let t = active-theme.get()
  if preview-state.get() {
    colorbox-block(colorbox(
      title: localized-string("preview"),
      color: t.gray-box,
      {
        set text(fill: t.text-fill)
        body
      },
    ))
  }
}

#let _space-func = [ ].func()
#let _linebreak-func = [\n].func()
#let _seq-func = ([a] + [b]).func()

#let content-to-text(it) = {
  if type(it) == str { return it }
  if type(it) != content { return str(it) }

  let f = it.func()
  if f == _space-func or f == _linebreak-func { return " " }
  if it.has("text") { return it.text }
  if f == _seq-func and it.has("children") {
    return it.children.map(content-to-text).join()
  }
  if it.has("body") { return content-to-text(it.body) }
  if it.has("child") { return content-to-text(it.child) }
  ""
}

#let unpack-meta-and-body(args, keys, defaults: (:), max-pos: none) = {
  let pos = args.pos()
  let named = args.named()

  let has-body = "body" in named
  if pos.len() == 0 and not has-body {
    panic("Expected a body argument.")
  }

  let body = if has-body { named.at("body") } else { pos.last() }
  let meta-pos = if has-body { pos } else { pos.slice(0, pos.len() - 1) }

  let limit = if max-pos == none { keys.len() } else { max-pos }
  if meta-pos.len() > limit {
    panic("Too many positional arguments.")
  }

  let out = (:)
  for (i, k) in keys.enumerate() {
    let fallback = defaults.at(k, default: none)
    let val = named.at(k, default: meta-pos.at(i, default: fallback))
    out.insert(k, if val == none { fallback } else { val })
  }

  (meta: out, body: body)
}

#let todo(
  ..args,
) = context {
  let (meta, body) = unpack-meta-and-body(
    args,
    ("state", "priority", "deadline"),
    defaults: (state: "TODO", priority: "Medium", deadline: none),
  )
  let (state, priority, deadline) = meta

  let t = active-theme.get()
  let state-boxes = (
    TODO: t.yellow-box,
    WIP: t.orange-box,
    DONE: t.gray-box,
  )

  if state not in state-boxes {
    panic("Invalid todo state '" + str(state) + "'.")
  }

  if priority not in ("Low", "Medium", "High") {
    panic("Invalid todo priority '" + str(priority) + "'")
  }

  let deadline-iso = none
  let deadline-label = none

  if deadline != none {
    if type(deadline) != str {
      panic(
        "Deadline must be a string or none, got " + str(type(deadline)) + ".",
      )
    }

    // let time-format = if deadline.contains(":") {
    //   "[weekday repr:long] [year]-[month]-[day] [hour]:[minute]"
    // } else {
    //   "[weekday repr:long] [year]-[month]-[day]"
    // }
    let time-format = "[weekday repr:long] [year]-[month]-[day] [hour]:[minute]"

    let deadline-moment = parse-date(deadline)
    if deadline-moment == none {
      panic("Could not parse deadline '" + deadline + "'.")
    }

    deadline-iso = to-iso(deadline-moment)
    let deadline-dt = to-typst-datetime(deadline-moment)
    deadline-label = deadline-dt.display(time-format)
  }

  let body-text = content-to-text(body).trim()

  colorbox-block[
    #metadata((
      state: state,
      priority: priority,
      deadline: deadline-iso,
      body: body-text,
    )) <todo>
    #colorbox(
      color: state-boxes.at(state),
      {
        set text(fill: t.text-fill)
        text(weight: "bold", state)
        if deadline-label != none {
          h(0.5em)
          set text(style: "italic")
          show: underline
          [(#deadline-label)]
        }
        body
      },
    )]
}

#let _pseudocode-list = pseudocode-list.with(
  hooks: 0.5em,
  // booktabs: true,
)
#let pseudocode-list(..args) = text(
  font: "JetBrainsMono NF",
  _pseudocode-list(..args),
)

#let gap = [- #v(0.2em)]

#let va = math.arrow
#let ub(x) = $upright(bold(#x))$
#let bmat(..xs) = $mat(..xs, delim: "[")$
#let dlim(x) = $display(lim_(#x))$
#let unit(u) = $upright(#u)$

#let da = $dif a$
#let db = $dif b$
#let dc = $dif c$
#let dd = $dif d$
#let de = $dif e$
#let df = $dif f$
#let dg = $dif g$
#let dh = $dif h$
#let di = $dif i$
#let dj = $dif j$
#let dk = $dif k$
#let dl = $dif l$
#let dm = $dif m$
#let dn = $dif n$
#let do = $dif o$
#let dp = $dif p$
#let dq = $dif q$
#let dr = $dif r$
#let ds = $dif s$
#let dt = $dif t$
#let du = $dif u$
#let dv = $dif v$
#let dw = $dif w$
#let dx = $dif x$
#let dy = $dif y$
#let dz = $dif z$
#let dA = $dif A$
#let dB = $dif B$
#let dC = $dif C$
#let dD = $dif D$
#let dE = $dif E$
#let dF = $dif F$
#let dG = $dif G$
#let dH = $dif H$
#let dI = $dif I$
#let dJ = $dif J$
#let dK = $dif K$
#let dL = $dif L$
#let dM = $dif M$
#let dN = $dif N$
#let dO = $dif O$
#let dP = $dif P$
#let dQ = $dif Q$
#let dR = $dif R$
#let dS = $dif S$
#let dT = $dif T$
#let dU = $dif U$
#let dV = $dif V$
#let dW = $dif W$
#let dX = $dif X$
#let dY = $dif Y$
#let dZ = $dif Z$

#let deduplicate(xs) = {
  let seen = ()
  for x in xs {
    if x not in seen {
      seen.push(x)
    }
  }
  seen
}

#let as-array(v) = {
  if type(v) == array { v } else if v == none { () } else { (v,) }
}

#let panic-empty-string(arr, field: none, id: none) = {
  let where = if field != none { " in '" + field + "'" } else { "" }
  let note = if id != none { " [note " + str(id) + "]" } else { "" }

  for (i, s) in arr.enumerate() {
    if type(s) != str {
      let msg = (
        "Expected string"
          + where
          + note
          + " at index "
          + str(i)
          + ", got "
          + repr(type(s))
          + ": "
          + repr(s)
      )
      panic(msg)
    }

    if s.trim() == "" {
      let msg = (
        "Empty string" + where + note + " at index " + str(i) + ": " + repr(arr)
      )
      panic(msg)
    }
  }
  arr
}

#let note-document(meta, body) = context {
  let meta-final = (
    id: meta.at("id"),
    title: meta.at("title", default: "Untitled"),
    author: meta.at("author", default: none),
    date: meta.at("date", default: none),
    lang: meta.at("lang", default: "en"),
    daily: meta.at("daily", default: false),
    aliases: panic-empty-string(
      deduplicate(as-array(meta.at(
        "aliases",
        default: (),
      ))),
      field: "aliases",
    ),
    tags: panic-empty-string(
      deduplicate(as-array(meta.at(
        "tags",
        default: (),
      ))),
      field: "tags",
    ),
  )

  // TODO revert default
  let colorscheme = sys.inputs.at("colorScheme", default: "light")
  let t = themes.at(colorscheme, default: themes.light)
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

  if preview-state.get() {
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
