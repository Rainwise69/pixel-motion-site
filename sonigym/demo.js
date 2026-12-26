document.addEventListener('DOMContentLoaded',()=>{
const note=document.createElement('a');
note.href='/sonigym/';note.onclick=()=>{sessionStorage.removeItem('sg-preview-v1');localStorage.removeItem('sonigym_area_demo_v2')};window.addEventListener('pageshow',e=>{if(e.persisted&&!sessionStorage.getItem('sg-preview-v1'))location.reload()});note.textContent='Demo · Sair';note.style.cssText='position:fixed;bottom:5px;left:8px;z-index:5000;background:#081a38;color:white;border:1px solid #fff7;font:600 14px system-ui;padding:5px 12px;border-radius:20px;text-decoration:none';
document.body.append(note);
document.addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.origin!==location.origin){e.preventDefault();alert('Demonstração: não serão enviados pedidos nem abertas ligações externas.')}},true)
});