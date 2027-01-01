import light from './media/light.wav'
import step from './media/step.wav'
import heavy from './media/heavy.wav'
import take from './media/take.wav'
import strike from './media/strike.wav'
import glint from './media/glint.wav'
import glass from './media/glass.wav'

const bank = { light, step, heavy, take, strike, glint, glass }
type Sound = keyof typeof bank
export type Cue =
  'move' | 'capture' | 'skill' | 'skillTake' | 'castle' | 'reset' | 'undo' | 'check' | 'finish'
type Hit = [id: Sound, volume: number, delay?: number, rate?: number]
let stepIndex = 0,
  takeIndex = 0

function sequence(cue: Cue): Hit[] {
  const steps: Sound[] = ['step', 'light', 'heavy']
  switch (cue) {
    case 'move':
      return [[steps[stepIndex++ % 3], 0.9]]
    case 'capture':
      return [[takeIndex++ % 2 ? 'take' : 'strike', 0.98]]
    case 'skill':
      return [
        ['heavy', 0.9],
        ['glint', 0.75, 0.046],
      ]
    case 'skillTake':
      return [
        ['strike', 0.96],
        ['glint', 0.8, 0.128],
      ]
    case 'castle':
      return [
        ['step', 0.8],
        ['heavy', 0.8, 0.115, 0.89],
      ]
    case 'reset':
      return [
        ['light', 0.64, 0, 1.08],
        ['take', 0.5, 0.083, 1.15],
      ]
    case 'undo':
      return [['light', 0.63, 0, 0.82]]
    case 'check':
      return [['glass', 0.86, 0.16, 0.86]]
    case 'finish':
      return [
        ['glint', 0.8, 0.16, 0.77],
        ['glass', 0.84, 0.28],
      ]
  }
}

let ctx: AudioContext | undefined
let output: GainNode | undefined
const sounds = new Map<Sound, Promise<AudioBuffer>>()

// Predecode once, outside the pointer move path. Resuming on the first
// gesture keeps playback available on touch devices and on offline pages.
export function prepareSound(volume: number) {
  if (!volume) return
  try {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: 'interactive' })
      output = ctx.createGain()
      output.connect(ctx.destination)
      for (const [id, url] of Object.entries(bank)) {
        const context = ctx
        const decoded = fetch(url)
          .then((r) => r.arrayBuffer())
          .then((bytes) => context.decodeAudioData(bytes))
        sounds.set(id as Sound, decoded)
        void decoded.catch(() => sounds.delete(id as Sound))
      }
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    setLevel(volume)
  } catch {
    /* Unsupported audio never prevents a move. */
  }
}
export function setLevel(volume: number) {
  if (output && ctx) output.gain.setTargetAtTime(volume / 100, ctx.currentTime, 0.008)
}

export function playSound(cue: Cue, volume: number) {
  if (!volume) return
  prepareSound(volume)
  const context = ctx,
    target = output
  if (!context || !target) return
  const start = context.currentTime
  for (const [id, level, delay = 0, rate = 1] of sequence(cue)) {
    void sounds
      .get(id)
      ?.then((buffer) => {
        const player = context.createBufferSource()
        player.buffer = buffer
        player.playbackRate.value = rate
        const gain = context.createGain()
        gain.gain.value = level
        player.connect(gain).connect(target)
        player.start(Math.max(start + delay, context.currentTime))
      })
      .catch(() => {})
  }
}
