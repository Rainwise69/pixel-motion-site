(() => {
  const local = true;
  const whatsapp = message => 'https://wa.me/351916244705?text=' + encodeURIComponent(message);
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };

  // Os dados reais substituem os exemplos após validação pela Sónia.
  const products = [];
  const partners = [];
  const samples = [
    { name: 'T-shirt SoniGym', price: 18, sizes: ['S', 'M', 'L', 'XL'], color: '#152e53' },
    { name: 'Top SoniGym', price: 16, sizes: ['XS', 'S', 'M', 'L'], color: '#f99b25', tank: true },
    { name: 'T-shirt Classic', price: 20, sizes: ['S', 'M', 'L'], color: '#3064ac' }
  ];
  const samplePartners = [
    { name: 'Fisioterapia', benefit: '10%', description: 'na primeira consulta', channel: 'Presencial', terms: 'Indica que és sócio ao marcar e apresenta o cartão de sócio na consulta.' },
    { name: 'Material de treino', benefit: '5%', description: 'em acessórios de treino', channel: 'Online', terms: 'Usa o código de exemplo SONI5 no carrinho da loja parceira, antes de pagar.' }
  ];
  const partnerList = document.querySelector('[data-partners]');
  if (partnerList) {
    const demo = local && !partners.length;
    const items = demo ? samplePartners : partners;
    document.querySelector('[data-sample]').hidden = !demo;
    document.querySelector('[data-empty]').hidden = !!items.length;
    for (const partner of items) {
      const row = el('article');
      const offer = el('div');
      offer.append(el('strong', partner.benefit), el('span', partner.description));
      const info = el('div');
      const details = el('details');
      details.append(el('summary', 'Como usar'), el('p', partner.terms));
      info.append(el('p', partner.channel, 'eyebrow'), el('h2', partner.name), details);
      row.append(offer, info);
      partnerList.append(row);
    }
  }

  const grid = document.querySelector('[data-products]');
  if (grid) {
    const demo = local && products.length === 0;
    document.querySelector('[data-sample]').hidden = !demo;
    const items = demo ? samples : products;
    document.querySelector('[data-empty]').hidden = items.length > 0;
    for (const item of items) {
      const card = el('form');
      card.setAttribute('aria-label', item.name);
      const art = el('div', '', 'product-art');
      if (demo) {
        const shape = el('div', '', item.tank ? 'garment tank' : 'garment');
        shape.style.backgroundColor = item.color;
        const logo = el('img');
        logo.src = 'assets/sonigym-logo-white-dark.png';
        logo.alt = '';
        shape.append(logo);
        art.append(shape);
      } else {
        const photo = el('img');
        photo.src = item.photo;
        photo.alt = item.name;
        art.append(photo);
      }
      const price = item.price.toLocaleString('pt-PT', {style:'currency', currency:'EUR'});
      const sizes = el('fieldset');
      sizes.append(el('legend', 'Tamanho'));
      for (const size of item.sizes) {
        const label = el('label');
        const input = el('input');
        input.type = 'radio';
        input.name = 'size';
        input.value = size;
        input.required = true;
        label.append(input, el('span', size));
        sizes.append(label);
      }
      const submit = el('button', demo ? 'Simular pedido' : 'Pedir por WhatsApp', 'button button-dark button-full');
      card.append(art, el('h2', item.name), el('strong', price), sizes, submit);
      card.addEventListener('submit', event => {
        event.preventDefault();
        const size = new FormData(card).get('size');
        const message = 'Olá, Sónia! Gostava de encomendar ' + item.name + ', tamanho ' + size + ' (' + price + '). Podes confirmar a disponibilidade e o prazo de entrega?';
        if (demo) {
          const order = document.querySelector('#order');
          order.querySelector('blockquote').textContent = message;
          order.showModal();
        } else {
          location.assign(whatsapp(message));
        }
      });
      grid.append(card);
    }
  }

  const trigger = document.querySelector('[data-guide]');
  if (!trigger) return;
  const guide = el('dialog', '', 'pick-dialog');
  guide.setAttribute('aria-labelledby', 'guide-title');
  document.body.append(guide);
  const paths = {
    'No ginásio em Cabaços': [
      ['Treinar por minha conta', 'Cardio e musculação', 'Podes treinar em acesso livre dentro do horário do ginásio.', 'Ver horários', 'ginasio.html#horarios'],
      ['Treinar em grupo', 'Aulas de grupo', 'Compara Step, dança, Pilates e as restantes modalidades.', 'Explorar aulas', 'ginasio.html#modalidades'],
      ['Ter acompanhamento individual', 'Treino pessoal', 'Combina o teu horário diretamente com a Sónia.', 'Perguntar por PT', whatsapp('Olá, Sónia! Gostava de saber mais sobre PT em Cabaços.')]
    ],
    'Em casa ou em viagem': [
      ['Usar o que tenho em casa', 'Tudo Serve', 'Usa o peso do corpo e objetos do dia a dia. Incluído no Super Soni por 19 €/mês.', 'Conhecer o Tudo Serve', 'programa.html#tudo-serve'],
      ['Fazer treino funcional', 'SoniX Power', 'Treina força e resistência com sessões de intensidade adaptável. Super Soni: 19 €/mês.', 'Conhecer o SoniX Power', 'programa.html#sonix-power'],
      ['Alternar entre os dois programas', 'Hiper Soni', 'Tens acesso ao Tudo Serve e ao SoniX Power por 29 €/mês.', 'Comparar planos', 'planos.html#packs']
    ]
  };
  function action(label, run, cls='guide-option') {
    const btn = el('button', label, cls);
    btn.type = 'button';
    btn.addEventListener('click', run);
    return btn;
  }
  function show(place, choice) {
    const title = el('h2', choice ? choice[1] : place ? 'O que preferes fazer?' : 'Onde queres treinar?');
    title.id = 'guide-title';
    title.tabIndex = -1;
    const close = action('Fechar', () => guide.close(), 'guide-close');
    guide.replaceChildren(close, el('p', choice ? 'A tua sugestão' : 'Encontra o teu treino', 'eyebrow'), title);
    if (choice) {
      const link = el('a', choice[3], 'button button-dark');
      link.href = choice[4];
      link.addEventListener('click', () => guide.close());
      guide.append(el('p', choice[2]), link);
    } else if (place) {
      for (const item of paths[place]) guide.append(action(item[0], () => show(place, item)));
    } else {
      for (const name of Object.keys(paths)) guide.append(action(name, () => show(name)));
    }
    if (place) guide.append(action('Voltar', () => show(choice ? place : null), 'guide-back'));
    if (guide.open) title.focus();
  }
  trigger.hidden = false;
  trigger.addEventListener('click', () => { show(); guide.showModal(); });
})();
