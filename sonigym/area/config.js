/*
 * Configuração funcional da área privada SoniGym.
 *
 * O modo "DEMO" nunca cobra nem cria membros reais. Em produção usamos
 * "MEMBERSTACK" e os planos Live validados na conta da Sónia. Não colocar
 * chaves secretas neste ficheiro.
 */
window.SONIGYM = {
  MODE: "DEMO",
  MEMBERSTACK_APP_ID: "",

  PLANS: [
    {
      key: "super-tudo",
      memberstackPlanId: "demo",
      priceId: "demo",
      publicName: "Super Soni",
      internalName: "Super Soni · Tudo Serve",
      price: 19,
      type: "principal",
      checkoutFeatures: [
        "Biblioteca Tudo Serve",
        "Treinos adaptáveis com peso corporal e objetos disponíveis em casa",
        "Conteúdos atualizados regularmente, com a duração indicada em cada treino"
      ],
      entitlements: ["program:tudo-serve"]
    },
    {
      key: "super-power",
      memberstackPlanId: "demo",
      priceId: "demo",
      publicName: "Super Soni",
      internalName: "Super Soni · SoniX Power",
      price: 19,
      type: "principal",
      checkoutFeatures: [
        "Biblioteca SoniX Power",
        "Cross training adaptável para fazer em casa",
        "Conteúdos atualizados regularmente, com a duração indicada em cada treino"
      ],
      entitlements: ["program:sonix-power"]
    },
    {
      key: "hiper",
      memberstackPlanId: "demo",
      priceId: "demo",
      publicName: "Hiper Soni",
      internalName: "Hiper Soni",
      price: 29,
      type: "principal",
      checkoutFeatures: [
        "Bibliotecas Tudo Serve e SoniX Power",
        "Treinos gravados com diferentes ritmos e objetivos",
        "Conteúdos atualizados regularmente, com a duração indicada em cada treino"
      ],
      entitlements: ["program:tudo-serve", "program:sonix-power"]
    },
    {
      key: "internal-libraries",
      memberstackPlanId: "demo",
      priceId: null,
      publicName: "Acesso interno",
      internalName: "Acesso interno · Bibliotecas",
      price: 0,
      type: "internal",
      entitlements: ["program:tudo-serve", "program:sonix-power"]
    },
    {
      key: "ultra-1",
      memberstackPlanId: "demo",
      priceId: "demo",
      publicName: "Ultra Soni · 1×",
      internalName: "Ultra Soni · 1 sessão semanal",
      price: 69,
      type: "principal",
      checkoutFeatures: [
        "Bibliotecas Tudo Serve e SoniX Power",
        "1 sessão individual de PT online por semana · 30 minutos",
        "Preço de lançamento mantido enquanto a subscrição não for interrompida"
      ],
      entitlements: ["program:tudo-serve", "program:sonix-power", "pt:online"]
    },
    {
      key: "ultra-2",
      memberstackPlanId: "demo",
      priceId: "demo",
      publicName: "Ultra Soni · 2×",
      internalName: "Ultra Soni · 2 sessões semanais",
      price: 99,
      type: "principal",
      checkoutFeatures: [
        "Bibliotecas Tudo Serve e SoniX Power",
        "2 sessões individuais de PT online por semana · 30 minutos cada",
        "Preço de lançamento mantido enquanto a subscrição não for interrompida"
      ],
      entitlements: ["program:tudo-serve", "program:sonix-power", "pt:online"]
    },
    {
      key: "ultra-3",
      memberstackPlanId: "demo",
      priceId: "demo",
      publicName: "Ultra Soni · 3×",
      internalName: "Ultra Soni · 3 sessões semanais",
      price: 129,
      type: "principal",
      checkoutFeatures: [
        "Bibliotecas Tudo Serve e SoniX Power",
        "3 sessões individuais de PT online por semana · 30 minutos cada",
        "Preço de lançamento mantido enquanto a subscrição não for interrompida"
      ],
      entitlements: ["program:tudo-serve", "program:sonix-power", "pt:online"]
    },
    {
      key: "step-1",
      memberstackPlanId: "demo",
      priceId: null,
      publicName: "Step · 1×",
      internalName: "Step · 1 vez por semana",
      price: 15,
      type: "extra", // Histórico de subscrições, sem venda.
      entitlements: ["live:step-choice"]
    },
    {
      key: "step-2",
      memberstackPlanId: "demo",
      priceId: null,
      publicName: "Step · 2×",
      internalName: "Step · 2 vezes por semana",
      price: 25,
      type: "extra", // Histórico de subscrições, sem venda.
      entitlements: ["live:step-tuesday", "live:step-thursday"]
    },
    {
      key: "dance-kids",
      memberstackPlanId: "demo",
      priceId: null,
      publicName: "Soni Dance Kids",
      internalName: "Soni Dance Kids",
      price: 15,
      type: "extra", // Histórico de subscrições, sem venda.
      entitlements: ["live:dance-kids"]
    },
    {
      key: "dance",
      memberstackPlanId: "demo",
      priceId: null,
      publicName: "Soni Dance",
      internalName: "Soni Dance",
      price: 15,
      type: "extra", // Histórico de subscrições, sem venda.
      entitlements: ["live:dance"]
    }
  ],

  LIBRARY: [
    {
      id: "ts-001",
      title: "Tudo Serve · Corpo inteiro",
      program: "Tudo Serve",
      category: "tudo-serve",
      duration: "30 min",
      level: "Todos os níveis",
      entitlement: "program:tudo-serve",
      poster: "../assets/photo/sonia-ginasio.jpg",
      // Depois de configurar o vídeo no catálogo privado: { provider: "protected" }
      secureVideo: {provider:"file",src:"../assets/video/demo-treino.mp4"},
      published: "Treino 01"
    },
    {
      id: "ts-002",
      title: "Tudo Serve · Pernas e glúteos",
      program: "Tudo Serve",
      category: "tudo-serve",
      duration: "30 min",
      level: "Adaptável",
      entitlement: "program:tudo-serve",
      poster: "../assets/photo/sonia-step.jpg",
      secureVideo: {provider:"file",src:"../assets/video/demo-treino.mp4"},
      published: "Treino 02"
    },
    {
      id: "ts-003",
      title: "Tudo Serve · Mobilidade e força",
      program: "Tudo Serve",
      category: "tudo-serve",
      duration: "30 min",
      level: "Todos os níveis",
      entitlement: "program:tudo-serve",
      poster: "../assets/photo/sonia-retrato.jpg",
      secureVideo: {provider:"file",src:"../assets/video/demo-treino.mp4"},
      published: "Treino 03"
    },
    {
      id: "sx-001",
      title: "SoniX Power · Treino 01",
      program: "SoniX Power",
      category: "sonix-power",
      duration: "45 min",
      level: "Adaptável",
      entitlement: "program:sonix-power",
      poster: "../assets/video/demo-treino-poster.jpg",
      secureVideo: {provider:"file",src:"../assets/video/demo-treino.mp4"},
      published: "Treino 01"
    },
    {
      id: "sx-002",
      title: "SoniX Power · Resistência",
      program: "SoniX Power",
      category: "sonix-power",
      duration: "45 min",
      level: "Intermédio",
      entitlement: "program:sonix-power",
      poster: "../assets/photo/sonia-ginasio.jpg",
      secureVideo: {provider:"file",src:"../assets/video/demo-treino.mp4"},
      published: "Treino 02"
    },
    {
      id: "sx-003",
      title: "SoniX Power · Velocidade",
      program: "SoniX Power",
      category: "sonix-power",
      duration: "45 min",
      level: "Adaptável",
      entitlement: "program:sonix-power",
      poster: "../assets/photo/sonia-step.jpg",
      secureVideo: {provider:"file",src:"../assets/video/demo-treino.mp4"},
      published: "Treino 03"
    }
  ],

  LIVE_CLASSES: [
    {
      id: "pt-online",
      day: "Por marcação",
      time: "30 minutos",
      name: "PT Ultra Soni",
      note: "Sessão individual com a Sónia",
      entitlement: "pt:online",
      delivery: "embedded",
      roomUrl: null
    }
  ]
};
