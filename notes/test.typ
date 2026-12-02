#import "preamble.typ": *
#show: note-document.with((
  id: "test",
  title: "Test note",
  author: "Olai Solsvik",
  date: "2026-11-25",
  lang: "nb",
  aliases: ("foo", "bar"),
))

#context [
  #text.lang
]

= Hello, World!

#link("typst-note://test2")[Test 2!]

#note[
  hello, world
]

#lorem(100)

abcdef

== test123

#lorem(200)

= omg

virker det?

ja det ser sånn ut

== oioioi

```py
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
df = pd.read_csv("test.csv")
print(df["abc"].value_counts())
```

#lorem(100)

#lorem(100)

#lorem(400)
