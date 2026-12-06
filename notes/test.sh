#!/usr/bin/env bash

# Query heading locations
PREVIEW=1

# typst eval \
#   'query(heading).map(h => { let pos = h.location().position(); let lbl = h.at("label", default: none); (level: h.level, body: h.body, label: if lbl != none { str(lbl) } else { none }, page: pos.page, x: pos.x.pt(), y: pos.y.pt()) })' \
#   --in test.typ \
#   --input "preview=$PREVIEW"

# typst eval \
#   'query(selector.or(heading, figure, math.equation, table)).filter(el => el.at("label", default: none) != none).map(el => { let pos = el.location().position(); let lbl = el.at("label", default: none); (label: str(lbl), kind: repr(el.func()), page: pos.page, x: pos.x.pt(), y: pos.y.pt()) })' \
#   --in test.typ \
#   --input "preview=$PREVIEW"

typst eval \
  'query(link).filter(it => type(it.dest) == str and it.dest.starts-with("typst-note://"))' \
  --in test.typ \
  --input "preview=$PREVIEW"
