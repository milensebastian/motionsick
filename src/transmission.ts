import type { Socket } from 'socket.io-client';
import type { Sample } from '../shared/protocol';
/** Volatile alone may buffer during transport shutdown; require an open, paired socket. */
export function sendLiveSample(socket:Socket,sample:Sample){
  if(!socket.connected||socket.io.engine?.readyState!=='open')return false;
  socket.volatile.emit('sample',sample);return true;
}
