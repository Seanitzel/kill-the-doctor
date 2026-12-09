import {PATIENT_PAGE_LINES} from './dialogue-v25.js';
import {dialogueKey} from './life-rules.js';
import recordings from './hospital-announcement-manifest.json' with {type:'json'};
// Fictional patient identities, scoped to the current Story country.
export const PAGE_NAMES=Object.freeze({
 france:['Julien Moreau','Claire Dubois','Nicolas Bernard','Émilie Lefèvre'],
 nigeria:['Ayo Akinleye','Chiamaka Nwosu','Tunde Adeyemi','Zainab Bello'],
 china:['Zhang Wei','Li Na','Wang Jun','Chen Mei'],
 india:['Arjun Sharma','Ananya Patel','Rohan Mehta','Priya Singh'],
 russia:['Dmitri Sokolov','Anna Petrova','Ivan Kuznetsov','Maria Volkova'],
 venezuela:['Alejandro Rojas','Valentina Pérez','Diego Mendoza','Isabella Torres'],
 america:['Michael Bennett','Olivia Johnson','Ethan Davis','Emma Wilson'],
 romania:['Mihai Popescu','Ioana Dumitrescu','Alexandru Stan','Elena Radu'],
 uganda:['Mugisha Kato','Sarah Namusoke','David Ssemanda','Grace Nankya'],
 england:['Oliver Hughes','Sarah Collins','David Parker','Emily Carter'],
});
export const ORIGINAL_PAGE_NAMES=PATIENT_PAGE_LINES.map(line=>line.split(',')[0]);
export function patientPages(country,mode='story'){const names=PAGE_NAMES[country]||PAGE_NAMES.america;return PATIENT_PAGE_LINES.map((line,i)=>line.replace(ORIGINAL_PAGE_NAMES[i],names[i]));}
export function isCountryPage(text){return Object.keys(PAGE_NAMES).some(id=>patientPages(id).includes(text));}

export function recordedCountryAnnouncement(country,text){
 const countryRecordings=recordings[country];
 if(!Array.isArray(countryRecordings))return null;
 const key=dialogueKey(text,'female');
 return countryRecordings.includes(key)?{key:`countries/pa/${country}/${key}`,language:'en'}:null;
}
