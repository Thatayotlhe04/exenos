// Commercial electricity statements. Keep civil dates independent of device timezone.
// No locale guess between month-first and day-first dates on imported records.
const names='january february march april may june july august september october november december'.split(' ')
const pad=v=>String(v).padStart(2,'0')
function named(s){
 return names.findIndex(n=>n===s.toLowerCase()||n.slice(0,3)===s.toLowerCase()||n==='september'&&/^sept$/i.test(s))+1
}
function checked(y,m,d){
 const iso=y+'-'+pad(m)+'-'+pad(d)
 const date=new Date(iso+'T00:00:00Z')
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===iso?iso:''
}
export function civil(raw){
 const s=raw.trim()
 let a=s.match(/^((?:19|20)\d\d)([./-])(\d{1,2})\2(\d{1,2})$/)
 if(a)return checked(a[1],a[3],a[4])
 a=s.match(/^(\d{1,2})([./-])(\d{1,2})\2((?:19|20)\d\d)$/)
 if(a)return +a[1]>12||+a[1]===+a[3]?checked(a[4],a[3],a[1]):''
 a=s.match(/^(\d{1,2})[ .-]+([a-z]+)[ .-]+((?:19|20)\d\d)$/i)
 if(a)return checked(a[3],named(a[2]),a[1])
 a=s.match(/^([a-z]+) +(\d{1,2}),? +((?:19|20)\d\d)$/i)
 return a?checked(a[3],named(a[1]),a[2]):''
}
export function month(raw,spreadsheet=false){
 const s=raw.trim()
 const ym=s.match(/^((?:19|20)\d\d)[./-](0?[1-9]|1[0-2])$/)
 if(ym)return ym[1]+'-'+pad(ym[2])
 const my=s.match(/^(0?[1-9]|1[0-2]|[a-z]+)[ ./-]+((?:19|20)\d\d)$/i)
 if(my){
  const m=Number(my[1])||named(my[1])
  return m?my[2]+'-'+pad(m):''
 }
 if(spreadsheet&&/^\d{5}$/.test(s)&&+s>=25569&&+s<73050)
  return new Date((Number(s)-25569)*86400000).toISOString().slice(0,7)
 return civil(s).slice(0,7)
}
// Keep both endpoints or flag the interval for review. Never collapse a
// partially understood date range to the first recognisable month.
export function interval(s){
 if(s.length>160)return ['unknown','unknown']
 const pair=s.match(/^(.+?)(?:\s+(?:to|through|until)\s+|\s+-\s+|[–—])(.+)$/i)
 if(pair)return [civil(pair[1])||'unknown',civil(pair[2])||'unknown']
 if(/\d[./-]\d.*(?:\bto\b|-).*\d[./-]\d/i.test(s))return ['unknown','unknown']
 return null
}
