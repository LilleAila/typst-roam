#import "_preamble.typ": *
#show: note-document.with((
  id: "20261212T191834",
  title: "abc",
  author: "Olai Solsvik",
  date: "2026-12-12",
  lang: "en",
  aliases: ("abc", "def"),
  tags: ("some-tag",),
))

= Hello, World!

#preview[
  This should only show up in previews
]

#todo("TODO", "High")[
  Do something
]

#todo("DONE", "Medium")[
  Do something else
]

#todo("WIP", "Low")[
  Do another thing
]

#note[
  This is a note
]

#task[
  And this is a task
]
