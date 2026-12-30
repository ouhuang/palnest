export type Translations = Record<string,string>
export interface Dex {
  pals: {id:string; name:string; names?:Translations; en:string; no:string; male:number}[]
  skills: {id:string; name:string; names?:Translations; descriptions?:Translations; rank:number; desc:string}[]
}
export interface Pet {pal:number; sex:number; traits:string[]}
export interface Roster {allowHelpers?:boolean; roster:Pet[]; target:number; wanted:string[]}
export interface Member {pal:number; sex:number|null; traits:string[]; external?:boolean; step?:number; index?:number}
export interface Step {father:Member; mother:Member; child:Member}
export interface Route {
  steps:Step[]
  result?:Member
  missing:string[]
  unmatched:string[]
  suggestions:{pet:Pet;other:number}[]
}
export interface Player {uid:string;name:string;pets:Pet[];skipped:number;unknown:number}
export interface Advice {focus:number;topic:string}
