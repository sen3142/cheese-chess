import { chooseMove, type Search } from './computer'

self.onmessage = (event: MessageEvent<Search>) => {
  self.postMessage(chooseMove(event.data))
}
