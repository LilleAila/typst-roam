#import "@local/notes-lib:0.1.0": *
#show: note-document.with((
  id: "test",
  title: "Test note A",
  author: "Olai Solsvik",
  date: datetime.today().display("[year]-[month]-[day]"),
  lang: "nb",
  aliases: ("foo", "bar"),
  tags: ("abc", "def"),
))

#set heading(numbering: "1.")

= Hello, World! <start>

#link("typst-note://test2")[Test 2!]

Se der: @test-heading

#note[
  hello world
]

#task[
  this is a task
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

Og her er litt `inline code` wow

#lorem(100)

#lorem(100)

#lorem(400)

== Dette er en heading? <test-heading>

Meg: @fig-pfp

#figure(
  image("pfp.png", height: 10cm),
  caption: [oioi det er jo liderali meg],
) <fig-pfp>

@start

#lorem(500)
