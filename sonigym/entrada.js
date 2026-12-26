(async () => {
  const box = document.querySelector('form');
  const message = document.querySelector('[role=alert]');
  const session = 'sg-preview-v1';
  const unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const [salt, iv, data] = document.getElementById('payload').textContent.split('.');
  const cached = sessionStorage.getItem(session);
  async function show(raw) {
    const key = await crypto.subtle.importKey('raw', unpack(raw), 'AES-GCM', false, ['decrypt']);
    const html = await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(iv)},key,unpack(data));
    sessionStorage.setItem(session, raw);
    const scripts=[];
    const body=new TextDecoder().decode(html).replace(/<script [^>]+><\/script>/g,tag=>{scripts.push(tag.replace(' defer',''));return ''});
    document.open();
    document.write(body.replace('</body>',()=>scripts.join('')+'</body>'));
    document.close();
  }
  box.onsubmit = async e => {
    e.preventDefault();
    box.querySelector('button').disabled = true;
    message.textContent = 'A abrir…';
    try {
      const secret = await crypto.subtle.importKey('raw',new TextEncoder().encode(box.elements.pass.value.trim()),'PBKDF2',false,['deriveBits']);
      const bits = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unpack(salt),iterations:600000},secret,256);
      await show(btoa(String.fromCharCode(...new Uint8Array(bits))));
    } catch {
      message.textContent = 'Não foi possível abrir. Confirma a palavra-passe.';
      box.querySelector('button').disabled = false;
    }
  };
  if (cached) {
    document.body.style.visibility='hidden';
    if(document.readyState!=='complete') await new Promise(resolve=>window.addEventListener('load',()=>setTimeout(resolve,0),{once:true}));
    try { await show(cached); }
    catch { sessionStorage.removeItem(session); document.body.style.visibility=''; }
  }
})();
