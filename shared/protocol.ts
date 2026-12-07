import { z } from 'zod';
const value = z.number().finite().min(-10000).max(10000);
const vector = z.object({x:value,y:value,z:value});
export const sampleSchema = z.object({
  acceleration:vector, gravityIncluded:z.boolean(), rotation:vector,
  orientation:z.object({alpha:value.nullable(),beta:value.nullable(),gamma:value.nullable()}),
  screenAngle:z.number().finite().min(-360).max(360), timestamp:z.number().finite().nonnegative(), seq:z.number().int().nonnegative()
});
export type Sample = z.infer<typeof sampleSchema>;
export type Credentials = {id:string;token:string;role:'display'|'sensor';invite?:string};
export type Session = {id:string;token:string;invite:string;expiresAt:number;inviteExpiresAt:number};
export type Presence = {display:boolean;sensor:boolean;expiresAt:number};
export type SensorState = 'idle'|'streaming'|'hidden'|'denied'|'unsupported';
