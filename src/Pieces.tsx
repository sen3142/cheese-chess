import { memo } from 'react'
import type { Kind } from './rules'
import type { Side } from './game'

// The same six silhouettes are used on the board, in captures and in the guide.
export const Piece = memo(function Piece({ kind, side }: { kind: Kind; side: Side }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={'piece ' + side}
      aria-hidden="true"
      fill="var(--face)"
      stroke="var(--ink)"
      strokeWidth="3.35"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {kind === 'p' && (
        <>
          <path d="M39 43a16 16 0 1 1 22 0l4 6v5h-5c1 8 4 14 11 19q6 4 6 13H23q0-9 6-13c7-5 10-11 11-19h-5v-5Z" />
          <path
            fill="var(--shade)"
            stroke="none"
            d="M50 17A14 14 0 0 1 56 44L61 50H49Q66 31 50 17M50 54h8q1 13 13 22l4 8H25l2-6h35q-10-7-12-24Z"
          />
          <path d="M36 47H64a4 4 0 0 1 0 8H36a4 4 0 0 1 0-8Z" />
          <path d="M29 74H71" strokeWidth="2.4" />
          <path d="M42 28Q43 24 48 23" fill="none" stroke="var(--shine)" strokeWidth="3.6" />
        </>
      )}
      {kind === 'r' && (
        <>
          <path d="M29 42l-2 27-8 8-2 10h66l-2-10-8-8-2-27Z" />
          <path d="M57 43h12l2 26 8 9 1 7H20l1-5h46l-6-9Z" fill="var(--shade)" stroke="none" />
          <path d="M17 16h14v10h12V16h14v10h12V16h14v20l-11 9H28l-11-9Z" />
          <path fill="var(--shade)" stroke="none" d="M64 34l5-6h2V18h10v17l-10 8H29l-5-5h36Z" />
          <path d="M19 35h62M27 69h46M20 77h60" fill="none" />
        </>
      )}
      {kind === 'n' && (
        <>
          <path d="M24 81C23 63 49 58 43 41L38 48L29 51L23 59Q16 60 11 52L21 34L24 25L34 19L33 10L46 16C75 12 90 44 81 80Z" />
          <path
            d="M52 18Q80 26 81 63L76 52L80 77H55Q76 46 52 18M45 40Q52 54 34 66Q58 56 51 36Z"
            fill="var(--shade)"
            stroke="none"
          />
          <path d="M39 24L45 10L51 21Q76 34 67 66M18 52L20 49" fill="none" strokeWidth="3.5" />
          <path d="M28 31L37 28L32 35L28 36Z" stroke="none" fill="var(--detail)" />
          <path d="M21 76H79L84 87H16Z" />
          <path d="M20 85L21 82H70L67 78H78L81 85Z" fill="var(--shade)" stroke="none" />
        </>
      )}
      {kind === 'b' && (
        <>
          <circle cx="50" cy="16" r="7" />
          <path d="M35 57C22 47 28 34 50 21L60 28L47 42L51 46L65 33Q79 47 65 57Z" />
          <path d="M66 37Q75 47 64 56H51Q64 50 66 37" stroke="none" fill="var(--shade)" />
          <path d="M36 60Q37 69 22 76L18 87H82L78 76Q63 69 64 60Z" />
          <path d="M50 61h12q-2 9 15 17l3 7H21l2-5h42Q50 72 50 61" fill="var(--shade)" stroke="none" />
          <path d="M33 55H67a4 4 0 1 1 0 8H33a4 4 0 1 1 0-8ZM25 77Q50 70 75 77" />
        </>
      )}
      {kind === 'k' && (
        <>
          <path d="M45 7H55V14H62V22H55V36H45V22H38V14H45Z" strokeWidth="3.2" />
          <path d="M30 61C0 45 21 16 46 35L50 43L54 35C79 16 100 45 70 61Z" />
          <path d="M72 34Q91 45 67 58L55 59Q75 46 72 34Z" stroke="none" fill="var(--shade)" />
          <path d="M50 58Q30 39 50 26Q70 39 50 58Z" />
          <path d="M50 53V37" stroke="var(--detail)" fill="none" strokeWidth="3" />
        </>
      )}
      {kind === 'q' && (
        <>
          <path d="M28 59L12 30L33 44L29 20L44 40L50 14L56 40L71 20L67 44L88 30L72 59Z" />
          <path d="M52 55L83 36L71 57H51Z" fill="var(--shade)" stroke="none" />
          {[
            [12, 30],
            [29, 20],
            [50, 14],
            [71, 20],
            [88, 30],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r={5} />
          ))}
        </>
      )}
      {(kind === 'k' || kind === 'q') && (
        <>
          <path d="M29 57Q50 50 71 57Q68 70 79 76L83 87H17L21 76Q32 70 29 57Z" />
          <path d="M54 56l15 2q-3 12 8 19l3 8H20l2-5h44Q54 70 54 56Z" stroke="none" fill="var(--shade)" />
          <path d="M21 76Q50 68 79 76M30 64Q50 58 70 64" fill="none" strokeWidth="3.2" />
        </>
      )}
    </svg>
  )
})

export function Avatar({ side }: { side: Side }) {
  return <span className={'avatar ' + side} aria-hidden="true" />
}
