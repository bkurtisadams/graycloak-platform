# Gamma World v0.6.58 — Console check for the live server

`gamma-world/tools/live-check.js`: paste it into the browser console on Character Select, signed in, after a deploy.
It works on a throwaway character ("Live Check", id `gwtest-...`) and removes it afterwards; your own characters and
the browser's saves are not touched. It checks:

- the server answers, and the player is signed in;
- upload, and no second upload of the same character;
- trading on the server (the purse is the server's), and no trading during a fight;
- a fight begun in the browser reaching the server, the server playing it to the end, and the result kept on the
  character;
- a command on an old copy of the fight refused as stale, and fight commands refused with no fight;
- the test character removed.

It ends with a table of results and the time each call took (the median, and the slowest; the first call after a
quiet spell can take a few seconds while the server starts). With `?emu=1` it checks the local emulators instead.
