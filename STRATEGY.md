# Strategy — Draw the Cutest Puppy

- **First-glance aww:** oversized head on a small body, huge round eyes with
  double sparkle highlights, raised curious eyebrows, and a slight head tilt —
  the classic neoteny cues a viewer reads as "cute" instantly.
- **One gesture:** a raised waving paw with pink toe beans, plus a tiny tongue
  poking out sideways, gives the pup personality instead of a static pose.
- **Warm scene:** golden fur on a soft peach-to-mint sky, a grassy hill with
  daisies, floating hearts and sparkles; red collar with a gold heart tag for
  a single saturated accent.
- **Craft in code:** everything is rasterised by the program itself —
  anti-aliased ellipses/lines/arcs, seeded fur strokes clipped to head and
  body, and a hand-rolled PNG encoder (CRC32 + zlib). Deterministic output,
  1024×1024, well under the 1 MiB gate.
