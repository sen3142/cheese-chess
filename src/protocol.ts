import type { Side, Move } from './game.ts'
import type { pack } from './storage.ts'

export const roomPath = '/api/room'
export const roomTimes = [5, 10, 15, 30, 0]
export const roomCode = /^[1-9][0-9]{5}$/
export type Credentials = { code: string; ticket: string }
export type Hello =
  | { type: 'create'; side: Side; minutes: number }
  | { type: 'join'; code: string }
  | ({ type: 'resume' } & Credentials)
export type Command =
  | Hello
  | { type: 'leave' }
  | { type: 'ping' }
  | { type: 'move'; round: number; ply: number; from: number; to: number; promotion?: Move['promotion'] }
  | { type: 'resign' | 'again'; round: number }
export type Snapshot = Credentials & {
  type: 'state'
  side: Side
  round: number
  ready: boolean
  peer: boolean
  again: Side | null
  game: ReturnType<typeof pack>
  warning?: string
}
export type Reply = Snapshot | { type: 'closed'; message: string } | { type: 'pong' }
