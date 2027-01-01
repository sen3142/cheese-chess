# Media Credits

## Chess pieces and logo

The board and Piece Guide use the six SVG piece designs in [Pieces.tsx](../Pieces.tsx). The site logo is [cheese.svg](../cheese.svg).

## Sound effects

Sound generated the original wooden chess-piece impacts and glass tones. The samples were filtered, layered, leveled, and faded, then saved as 32 kHz mono PCM WAV files. Playback and mixing are in [audio.ts](../audio.ts).

| Files | Use |
| --- | --- |
| `light.wav`, `step.wav`, `heavy.wav` | Three wooden sounds alternate on regular moves. Castling plays two impacts. |
| `strike.wav`, `take.wav` | Two short impacts for captures. |
| `glint.wav`, `glass.wav` | Skill moves, promotion, check, and game-end cues. |

## Font

The variable [Nunito font](./nunito.woff2) comes from Fontsource. Its [license](./OFL-nunito.txt) ships with the web and offline editions.
