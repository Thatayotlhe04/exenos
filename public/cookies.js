// No tracking. A local preference suppresses this notice after dismissal.
try {
 if(localStorage.getItem('exenos-cookie-notice')==='1'){}else showNotice()
} catch {showNotice()}
function showNotice(){
 const note=document.createElement('aside')
 note.className='cookieNote'
 note.setAttribute('aria-label','Cookie information')
 note.innerHTML='<div><strong>Essential cookies only</strong><p>We use a session cookie to keep you signed in for up to eight hours. No advertising or analytics cookies. <a href="/privacy">Privacy policy</a></p></div><button type="button">Got it</button>'
 note.querySelector('button').onclick=()=>{
  try{localStorage.setItem('exenos-cookie-notice','1')}catch{}
  note.remove()
 }
 document.body.append(note)
}
