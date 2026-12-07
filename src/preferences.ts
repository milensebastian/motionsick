import { z } from 'zod';
const percent=z.number().finite().min(0).max(100);
export const settingsSchema=z.object({
  mode:z.enum(['minimal','balanced','immersive']).default('balanced'),
  sensitivity:percent.default(45),intensity:percent.default(45),size:z.number().min(3).max(14).default(8),
  horizontal:z.enum(['x','y','z']).default('x'),vertical:z.enum(['x','y','z']).default('y'),
  invertX:z.boolean().default(false),invertY:z.boolean().default(true),
  style:z.enum(['dots','rings','dashes']).default('dots'),
  spacing:z.number().min(35).max(150).default(80),speed:z.number().min(10).max(150).default(75),
  smoothing:z.number().min(40).max(400).default(160),
  position:z.enum(['sides','top-bottom','all']).default('sides'),
  contrast:z.enum(['auto','black','white','custom']).default('auto'),
  color:z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#94e8e0'),
  horizon:z.boolean().default(false),
  avoidText:z.boolean().default(true),
});
export type Settings=z.infer<typeof settingsSchema>;
export const defaults:Settings=settingsSchema.parse({});
export function parsePreferences(value:unknown):Settings {
  if(!value||typeof value!=='object')return {...defaults};
  // Recover good fields independently from a stale or partially corrupted save.
  const result={...defaults};
  for(const key of Object.keys(settingsSchema.shape) as (keyof Settings)[]){
    const parsed=settingsSchema.shape[key].safeParse((value as Record<string,unknown>)[key]);
    if(parsed.success)Object.assign(result,{[key]:parsed.data});
  }
  return result;
}
export function loadPreferences(){try{return parsePreferences(JSON.parse(localStorage.getItem('cz-preferences-v1')??'{}'));}catch{return {...defaults};}}
