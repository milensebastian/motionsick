import type { SensorState } from './protocol';
export type LinkInput={connected:boolean;phone:boolean;sensorState:SensorState;fresh:boolean;ready?:boolean;expired?:boolean;reconnecting?:boolean;interrupted?:boolean};
export function linkStatus(s:LinkInput){
 if(s.expired)return 'Session expired';
 if(!s.connected)return s.reconnecting?'Reconnecting':s.interrupted?'Network interrupted':'Phone disconnected';
 if(!s.phone)return 'Phone disconnected';
 if(s.sensorState==='hidden')return 'Phone page suspended';
 if(!s.fresh||s.sensorState!=='streaming')return 'Connected but sensors inactive';
 if(s.ready===false)return 'Calibration required';
 return 'Connected and receiving sensors';
}
