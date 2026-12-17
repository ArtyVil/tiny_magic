# Credits

Tiny Magic's code, characters, scenery, spell effects and sounds were made for this game. All art and sound is generated in code. Nothing comes from Small Magic or Meowgic.

| What | Used for | Licence |
|---|---|---|
| [Three.js](https://threejs.org) 0.187.0 | 3D graphics | MIT |
| [vosk-browser](https://github.com/ccoreilly/vosk-browser) 0.0.8 | Running speech recognition in the browser. Changed: `scripts/prepare-voice.mjs` removes the step that saves the model in browser storage. | Apache 2.0 |
| [Vosk](https://alphacephei.com/vosk) and `vosk-model-small-en-us-0.15` | Speech recognition and its US English model | Apache 2.0 |
| [Trystero](https://github.com/dmotz/trystero) 0.27.0 | Connecting two players, through free public Nostr relays, for playing together. Includes `@trystero-p2p/core` and `@trystero-p2p/nostr`. | MIT |
| [noble-secp256k1](https://github.com/paulmillr/noble-secp256k1) 3.3.0, used by Trystero | Signing the introduction messages sent through the relays | MIT |
| [Grandstander](https://fontsource.org/fonts/grandstander), through Fontsource | Typeface | SIL Open Font License 1.1 |

The full licence texts are in `public/credits.txt`, which the game links to from its Credits screen.
