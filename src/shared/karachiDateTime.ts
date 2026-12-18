const TIME_ZONE='Asia/Karachi';
const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

/** Return the calendar date in Asia/Karachi, independent of the runtime timezone. */
export function karachiDateOnly(value:Date=new Date()):string {
 if(!Number.isFinite(value.getTime())) return '';
 const parts=formatter.formatToParts(value); const part=(type:string)=>parts.find(item=>item.type===type)?.value||'';
 return part('year')+'-'+part('month')+'-'+part('day');
}

/** Format a UTC ISO instant as a datetime-local value in Asia/Karachi. */
export function formatKarachiDateTimeLocal(value:string):string {
 const date=new Date(value); if(!Number.isFinite(date.getTime())) return '';
 const parts=formatter.formatToParts(date); const part=(type:string)=>parts.find(item=>item.type===type)?.value||'';
 return part('year')+'-'+part('month')+'-'+part('day')+'T'+part('hour')+':'+part('minute');
}

/** Parse a datetime-local wall time as Asia/Karachi (+05:00) and return a UTC ISO instant. */
export function parseKarachiDateTimeLocal(value:string):string|null {
 const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value); if(!match) return null;
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]),hour=Number(match[4]),minute=Number(match[5]);
 if(month<1||month>12||day<1||day>31||hour>23||minute>59) return null;
 const wall=new Date(0); wall.setUTCFullYear(year,month-1,day); wall.setUTCHours(hour,minute,0,0);
 if(wall.getUTCFullYear()!==year||wall.getUTCMonth()!==month-1||wall.getUTCDate()!==day) return null;
 return new Date(wall.getTime()-5*60*60*1000).toISOString();
}