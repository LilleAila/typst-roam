#import "_preamble.typ": *
#show: note-document.with((
  id: "20261212T191834",
  title: "abc",
  author: "Olai Solsvik",
  date: "2026-12-12",
  lang: "nb",
  aliases: (),
  tags: ("some-tag",),
))

= Hello, World!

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
