/* =========================================================
   BOXWAY P&S — логика сайта
   Данные, калькулятор, интерактив, анимации, заявка.
   Никаких внешних зависимостей: всё работает из файла.
   ========================================================= */
(() => {
  'use strict';

  /* ---------------------------------------------------------
     1. КОНФИГ — здесь меняются ссылки, когда появятся домен и боты
     --------------------------------------------------------- */
  const CONFIG = {
    company: 'BOXWAY',
    legal: 'BOXWAY P&S',
    domain: 'https://boxway-ps.github.io/boxway-ps/',
    telegramBot: 'https://t.me/boxway_ps_bot',   // бот BOXWAY P&S (расчёт и заявки)
    managerTg: 'https://t.me/BoxWayPS',          // менеджер: живые вопросы и сметы
    managerLabel: '@BoxWayPS',

    /* Поля ниже заполняются по мере появления. Пока значение пустое —
       блок в контактах прячется сам, и клиент не видит заглушек
       вроде «+7 (000) 000-00-00» или нерабочей ссылки. */
    maxBot: '',                                  // бот в MAX (когда появится)
    phoneDisplay: '',                            // телефон, например '+7 999 123-45-67'
    phoneRaw: '',                                // тот же номер без пробелов, для tel:
    email: 'boxway.ps@mail.ru',                  // почта для смет и договоров

    workHours: 'Ежедневно 07:00–23:00, аварийные выезды — круглосуточно',
    currency: '₽',
    costRatio: 0.55,          // доля бригаде от базовой ставки
    zoneMapUrl: '',

    // Приём заявок без почтовых сервисов.
    // Пусто — форма работает в режиме «собрали текст и отправили в Telegram».
    // Заполнено — заявка уходит на сервер и приходит вам в Telegram
    // автоматически, даже если клиент закрыл сайт.
    //
    // Самый простой вариант: этот адрес отдаёт сам Telegram-бот при запуске
    // (он печатает его в консоль). Запустите бота и впишите сюда, например:
    //   orderEndpoint: 'http://192.168.1.10:8090/api/order'
    // Если адрес оставить пустым — сайт продолжит работать без потерь.
    orderEndpoint: ''
  };

  const money = (n) => Math.round(n).toLocaleString('ru-RU') + ' ' + CONFIG.currency;
  const clamp = (n, a, b) => Math.min(Math.max(n, a), b);

  /* ---------------------------------------------------------
     2. ЗОНЫ ВЫЕЗДА

     Поле note — пояснение для клиента: чем объясняется коэффициент.
     Здесь НЕ должно быть внутренних заметок вроде «стабильный поток
     заявок» или «частые заказы»: это наша аналитика, а не информация
     для заказчика. Пишем только то, что честно объясняет цену.
     --------------------------------------------------------- */
  const ZONES = [
    { key:'center',    name:'Центр Москвы',            areas:'внутри ТТК',                       k:1.35, color:'#ff7a1a', note:'плотная застройка: сложнее подъезд, парковка и вывоз снега' },
    { key:'north',     name:'Север Москвы',            areas:'САО, Дмитровское, Ленинградское',  k:1.15, color:'#ffa14d', note:'Ленинградское и Дмитровское направления' },
    { key:'northeast', name:'Северо-Восток Москвы',    areas:'СВАО, Ярославское, Алтуфьево',     k:1.20, color:'#ffc38a', note:'Ярославское направление, в том числе за МКАД' },
    { key:'east',      name:'Восток Москвы',           areas:'ВАО, Щёлковское, Измайлово',       k:1.20, color:'#ffd9b8', note:'Щёлковское и Носовихинское направления' },
    { key:'southeast', name:'Юго-Восток Москвы',       areas:'ЮВАО, Рязанский, Марьино',         k:1.25, color:'#c9b3ff', note:'промышленные зоны, большие территории' },
    { key:'south',     name:'Юг Москвы',               areas:'ЮАО, Варшавское, Каширское',       k:1.20, color:'#b39dff', note:'Варшавское и Каширское направления' },
    { key:'southwest', name:'Юго-Запад Москвы',        areas:'ЮЗАО, Профсоюзная, Ленинский',     k:1.15, color:'#9d8cff', note:'Ленинский проспект и Профсоюзная' },
    { key:'west',      name:'Запад Москвы',            areas:'ЗАО, Кутузовский, Аминьевское',    k:1.15, color:'#8c9dff', note:'Кутузовское и Можайское направления' },
    { key:'northwest', name:'Северо-Запад Москвы',     areas:'СЗАО, Волоколамское, Строгино',    k:1.15, color:'#7fb0ff', note:'Волоколамское и Новорижское направления' },
    { key:'mo_near',   name:'Ближнее Подмосковье',     areas:'Химки, Мытищи, Балашиха, Одинцово, Красногорск', k:1.25, color:'#6fc4ff', note:'до 20 км от МКАД' },
    { key:'mo_mid',    name:'Среднее Подмосковье',     areas:'Пушкино, Дмитров, Ногинск, Подольск, Домодедово', k:1.45, color:'#4aa8f0', note:'20–50 км от МКАД' },
    { key:'mo_far',    name:'Дальнее Подмосковье',     areas:'дальние направления, КП и базы отдыха', k:1.75, color:'#2f7ad6', note:'свыше 50 км, считаем дорогу отдельно' }
  ];
  const zoneByKey = Object.fromEntries(ZONES.map(z => [z.key, z]));

  /* ---------------------------------------------------------
     3. УСЛУГИ
     item: { title, unit, price (за единицу), min, max, step, def, unitShort }
     --------------------------------------------------------- */
  const SERVICES = [
    {
      key:'snow', icon:'❄', title:'Снегоуборка', price:'от 70 ₽/м²',
      short:'Крыши, участки, дорожки, парковки, вывоз снега и обработка реагентами. Аварийные выезды в течение 3 часов.',
      note:'Приоритетное направление сезона. Работаем в премиальных районах Москвы и Подмосковья, часто — ночью, чтобы объект был чистым к утру.',
      items:[
        { key:'snow_roof',     title:'Очистка крыши от снега и наледи', unit:'м²', price:250, min:20, max:2000, step:10, def:180 },
        { key:'snow_ground',   title:'Очистка участка и двора',         unit:'м²', price:90,  min:50, max:5000, step:50, def:600 },
        { key:'snow_paths',    title:'Дорожки и входные группы',        unit:'м²', price:70,  min:10, max:1000, step:10, def:120 },
        { key:'snow_parking',  title:'Парковка и территория компании',  unit:'м²', price:60,  min:50, max:8000, step:50, def:500 },
        { key:'snow_remove',   title:'Вывоз снега',                     unit:'м³', price:900, min:5,  max:400,  step:5,  def:40 },
        { key:'snow_reagent',  title:'Обработка реагентами',            unit:'м²', price:40,  min:20, max:5000, step:20, def:300 },
        { key:'snow_urgent',   title:'Аварийный выезд (до 3 часов)',    unit:'выезд', price:15000, min:1, max:6, step:1, def:1 }
      ]
    },
    {
      key:'finish', icon:'🎨', title:'Чистовые работы', price:'от 300 ₽/м²',
      short:'Обои, штукатурка, покраска, плитка, ламинат, потолки, плинтус — финишная отделка под ключ.',
      note:'Работаем по образцам и смете заказчика. Материалы закупаем по согласованию или работаем с вашими.',
      items:[
        { key:'fin_wallpaper', title:'Поклейка обоев',            unit:'м²', price:350, min:10, max:600, step:5, def:60 },
        { key:'fin_plaster',   title:'Штукатурка стен',           unit:'м²', price:550, min:10, max:600, step:5, def:80 },
        { key:'fin_paint',     title:'Покраска стен и потолков',  unit:'м²', price:300, min:10, max:800, step:5, def:90 },
        { key:'fin_tile',      title:'Укладка плитки',            unit:'м²', price:900, min:5,  max:300, step:5, def:30 },
        { key:'fin_floor',     title:'Ламинат, паркет, кварцвинил', unit:'м²', price:450, min:10, max:500, step:5, def:60 },
        { key:'fin_ceiling',   title:'Натяжные потолки',          unit:'м²', price:700, min:10, max:400, step:5, def:50 },
        { key:'fin_skirting',  title:'Плинтус и молдинги',        unit:'м.п.', price:150, min:10, max:400, step:5, def:70 },
        { key:'fin_turnkey',   title:'Отделка под ключ',          unit:'м²', price:400, min:20, max:1000, step:10, def:100 }
      ]
    },
    {
      key:'rough', icon:'🧱', title:'Черновые работы', price:'от 250 ₽/м²',
      short:'Демонтаж, вынос мусора, стяжка, перегородки, электрика, сантехника, штукатурка по маякам.',
      note:'Начинаем с замера и плана работ. Мусор вывозим своим транспортом, помещение сдаём под чистовую.',
      items:[
        { key:'rough_demo_wall',  title:'Демонтаж стен и перегородок', unit:'м²', price:700, min:5, max:400, step:5, def:40 },
        { key:'rough_demo_cover', title:'Демонтаж покрытий',           unit:'м²', price:250, min:10, max:600, step:10, def:80 },
        { key:'rough_trash',      title:'Вынос строительного мусора',  unit:'м³', price:900, min:2, max:120, step:2, def:20 },
        { key:'rough_screed',     title:'Стяжка пола',                 unit:'м²', price:800, min:10, max:500, step:10, def:70 },
        { key:'rough_gkl',        title:'Перегородки, ГКЛ, каркас',    unit:'м²', price:900, min:5, max:300, step:5, def:45 },
        { key:'rough_electric',   title:'Электропроводка',             unit:'точка', price:600, min:3, max:150, step:1, def:25 },
        { key:'rough_plumbing',   title:'Сантехническая разводка',     unit:'точка', price:2500, min:1, max:40, step:1, def:6 },
        { key:'rough_beacons',    title:'Штукатурка по маякам',        unit:'м²', price:650, min:10, max:500, step:10, def:80 }
      ]
    },
    {
      key:'monolith', icon:'🏗', title:'Монолитные работы', price:'от 700 ₽/м²',
      short:'Опалубка, армирование, заливка бетона, фундаменты, бетонные полы и площадки.',
      note:'Работаем на частных объектах и небольших коммерческих площадках. Бетон и арматуру согласуем заранее.',
      items:[
        { key:'mon_formwork', title:'Монтаж опалубки',      unit:'м²', price:900,  min:10, max:600, step:10, def:60 },
        { key:'mon_rebar',    title:'Армирование',          unit:'м²', price:700,  min:10, max:600, step:10, def:60 },
        { key:'mon_pour',     title:'Заливка бетона',       unit:'м³', price:3500, min:2,  max:120, step:2,  def:20 },
        { key:'mon_found',    title:'Фундамент',            unit:'м²', price:2500, min:10, max:400, step:10, def:60 },
        { key:'mon_floor',    title:'Бетонные полы',        unit:'м²', price:1200, min:20, max:800, step:10, def:120 }
      ]
    },
    {
      key:'moving', icon:'🚚', title:'Переезды', price:'от 9 000 ₽',
      short:'Квартирные, офисные, дачные и межгород. Упаковка, разборка мебели, такелаж.',
      note:'Считаем по объекту: количество комнат или рабочих мест. Машину и грузчиков подбираем под объём.',
      items:[
        { key:'mv_flat1', title:'Переезд 1-комнатной',        unit:'объект', price:9000,  min:1, max:20, step:1, def:1 },
        { key:'mv_flat2', title:'Переезд 2-комнатной',        unit:'объект', price:14000, min:1, max:20, step:1, def:1 },
        { key:'mv_flat3', title:'Переезд 3-комнатной',        unit:'объект', price:19000, min:1, max:20, step:1, def:1 },
        { key:'mv_flat4', title:'Переезд 4+ комнат / дом',    unit:'объект', price:26000, min:1, max:20, step:1, def:1 },
        { key:'mv_office',title:'Офисный переезд',            unit:'раб. место', price:1200, min:5, max:300, step:5, def:25 },
        { key:'mv_country',title:'Дачный, загородный переезд', unit:'рейс',  price:12000, min:1, max:10, step:1, def:1 },
        { key:'mv_intercity',title:'Межгород',                unit:'км',    price:90,    min:20, max:2000, step:10, def:120 }
      ]
    },
    {
      key:'loading', icon:'📦', title:'Погрузка и разгрузка', price:'от 700 ₽/час',
      short:'Грузчики, разовая погрузка, разгрузка фур, такелаж крупногабарита, упаковка вещей.',
      note:'Минимальный заказ — 2 часа. За час считаем работу одного грузчика, включая путь в пределах зоны.',
      items:[
        { key:'ld_loader',  title:'Грузчики (чел/час)',        unit:'чел·час', price:700,   min:2, max:200, step:1, def:8 },
        { key:'ld_load',    title:'Разовая погрузка',          unit:'услуга',  price:4000,  min:1, max:20, step:1, def:1 },
        { key:'ld_truck',   title:'Разгрузка фуры',            unit:'услуга',  price:12000, min:1, max:10, step:1, def:1 },
        { key:'ld_rigging', title:'Такелаж крупногабарита',    unit:'услуга',  price:9000,  min:1, max:20, step:1, def:1 },
        { key:'ld_pack',    title:'Упаковка вещей',            unit:'м³',      price:800,   min:1, max:120, step:1, def:10 }
      ]
    },
    {
      key:'grounds', icon:'🌿', title:'Благоустройство и разнорабочие', price:'от 60 ₽/м²',
      short:'Уборка территории, спил деревьев, заборы, газон, земляные работы, помощь на складе и производстве.',
      note:'Берём как разовые задачи, так и регулярное обслуживание объекта по графику.',
      items:[
        { key:'gr_clean',   title:'Уборка территории',            unit:'м²',     price:60,    min:50, max:10000, step:50, def:500 },
        { key:'gr_trees',   title:'Спил и обрезка деревьев',      unit:'услуга', price:12000, min:1,  max:30,    step:1,  def:1 },
        { key:'gr_fence',   title:'Монтаж забора',                unit:'м.п.',   price:1500,  min:5,  max:500,   step:5,  def:40 },
        { key:'gr_lawn',    title:'Укладка газона',               unit:'м²',     price:500,   min:10, max:2000,  step:10, def:120 },
        { key:'gr_earth',   title:'Земляные работы',              unit:'м³',     price:1200,  min:2,  max:300,   step:2,  def:30 },
        { key:'gr_labor',   title:'Разнорабочие (чел/час)',       unit:'чел·час',price:600,   min:2,  max:300,   step:1,  def:16 }
      ]
    }
  ];
  const serviceByKey = Object.fromEntries(SERVICES.map(s => [s.key, s]));
  const itemByKey = {};
  SERVICES.forEach(s => s.items.forEach(i => { itemByKey[i.key] = { ...i, serviceKey: s.key, serviceTitle: s.title }; }));

  /* Снег — самый денежный сезонный блок: выносим наверх списка услуг */
  const orderedServices = [serviceByKey.snow, ...SERVICES.filter(s => s.key !== 'snow')];

  /* ---------------------------------------------------------
     4. РАСЧЁТ — та же логика, что в Telegram-боте
     --------------------------------------------------------- */
  function calcItem(itemKey, qty, zoneKey, opts = {}) {
    const item = itemByKey[itemKey];
    const zone = zoneByKey[zoneKey] || ZONES[0];
    if (!item) return null;

    const quantity = clamp(Number(qty) || item.min, item.min, item.max);
    const base = item.price * quantity;
    const zoneExtra = base * (zone.k - 1);
    const urgent = opts.urgent ? (base + zoneExtra) * 0.40 : 0;
    const night = opts.night ? (base + zoneExtra) * 0.25 : 0;
    const weekend = opts.weekend ? (base + zoneExtra) * 0.15 : 0;

    const subtotal = base + zoneExtra + urgent + night + weekend;
    const minimum = 6000;
    const total = Math.max(Math.ceil(subtotal / 100) * 100, minimum);

    const cost = base * CONFIG.costRatio + urgent * 0.7 + night * 0.75 + weekend * 0.7;
    const profit = total - cost;
    const margin = total > 0 ? (profit / total) * 100 : 0;

    // Оценка ресурсов бригады
    const hours = clamp(Math.round((quantity / 25) * 10) / 10, 1, 60);
    const workers = clamp(Math.ceil(quantity / 120) + 1, 2, 8);
    const brigades = clamp(Number(opts.brigades) || 2, 1, 4);

    return {
      item, zone, quantity,
      lines: [
        { label:`${item.title} · ${quantity} ${item.unit} × ${money(item.price)}`, value: base },
        { label:`Зона «${zone.name}» ×${zone.k.toFixed(2)}`, value: zoneExtra },
        opts.urgent ? { label:'Срочность ×1.40', value: urgent } : null,
        opts.night ? { label:'Ночная работа ×1.25', value: night } : null,
        opts.weekend ? { label:'Выходной день ×1.15', value: weekend } : null,
        subtotal < minimum ? { label:`Минимальный заказ ${money(minimum)}`, value: minimum - subtotal } : null
      ].filter(Boolean),
      total, cost, profit, margin,
      hours, workers, brigades,
      low: Math.round(total * 0.9 / 100) * 100,
      high: Math.round(total * 1.15 / 100) * 100,
      payback: Math.round(cost / Math.max(workers * hours, 1))
    };
  }

  /* ---------------------------------------------------------
     5. СЛУЖЕБНОЕ
     --------------------------------------------------------- */
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  };

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  async function copyText(text, okMsg = 'Скопировано') {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(okMsg); }
      catch { toast('Не удалось скопировать — выделите текст вручную'); }
      ta.remove();
    }
  }

  /* ---------------------------------------------------------
     6. ССЫЛКИ И КОНТАКТЫ
     --------------------------------------------------------- */
  function applyConfig() {
    const tgGeneric = 'https://t.me/boxway_ps_bot'; // заменится в CONFIG.telegramBot
    const tg = CONFIG.telegramBot || tgGeneric;
    const set = (sel, attr, val) => { const n = $(sel); if (n) n.setAttribute(attr, val); };
    ['#tgLinkServices', '#calcTg', '#tgChannel', '#formSendTg', '#tgFooter'].forEach(s => set(s, 'href', tg));

    // Менеджер — отдельная ссылка: клиенту важно видеть живого человека.
    const mgr = CONFIG.managerTg || tg;
    set('#managerChannel', 'href', mgr);
    set('#managerFooter', 'href', mgr);
    const mgrText = $('#managerText'); if (mgrText) mgrText.textContent = CONFIG.managerLabel || 'менеджер';

    /* Пустые контакты прячем целиком.
       Клиент не должен видеть ни «+7 (000) 000-00-00», ни нерабочую ссылку
       на MAX-бота, которого пока нет. Как только значение появится в CONFIG,
       блок покажется сам — править разметку не придётся. */
    const showIfFilled = (sel, value) => {
      const n = $(sel);
      if (!n) return;
      const filled = value !== undefined && value !== null && String(value).trim() !== '';
      n.hidden = !filled;
      if (filled) n.classList.add('in');   // блок виден сразу, без ожидания анимации
    };

    showIfFilled('#phoneChannel', CONFIG.phoneDisplay);
    showIfFilled('#maxChannel', CONFIG.maxBot);
    showIfFilled('#mailChannel', CONFIG.email);
    showIfFilled('#managerChannel', CONFIG.managerTg);
    showIfFilled('#managerFooter', CONFIG.managerTg);
    showIfFilled('#maxFooter', CONFIG.maxBot);

    const ph = $('#phoneChannel'); if (ph) ph.setAttribute('href', 'tel:' + CONFIG.phoneRaw);
    const pt = $('#phoneText'); if (pt) pt.textContent = CONFIG.phoneDisplay || '—';
    const ml = $('#mailChannel'); if (ml) ml.setAttribute('href', 'mailto:' + CONFIG.email);
    const mt = $('#mailText'); if (mt) mt.textContent = CONFIG.email || '—';

    // То же самое в подвале: пустые контакты не показываем.
    const pf = $('#phoneFooter');
    if (pf) {
      pf.hidden = !CONFIG.phoneDisplay;
      pf.setAttribute('href', 'tel:' + CONFIG.phoneRaw);
      pf.textContent = CONFIG.phoneDisplay || '—';
    }
    const mf = $('#mailFooter');
    if (mf) {
      mf.hidden = !CONFIG.email;
      mf.setAttribute('href', 'mailto:' + CONFIG.email);
      mf.textContent = CONFIG.email || '—';
    }

    const year = $('#year'); if (year) year.textContent = String(new Date().getFullYear());
  }

  /* ---------------------------------------------------------
     7. УСЛУГИ: рендер карточек
     --------------------------------------------------------- */
  function renderServices() {
    const grid = $('#servicesGrid');
    if (!grid) return;
    grid.innerHTML = '';
    orderedServices.forEach((s, idx) => {
      const card = el('article', 'svc reveal');
      card.setAttribute('data-service', s.key);
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');
      card.setAttribute('aria-expanded', 'false');
      card.innerHTML = `
        <div class="svc-ico">${s.icon}</div>
        <div class="svc-num">${String(idx + 1).padStart(2, '0')} / ${s.title.toUpperCase()}</div>
        <h3>${s.title}</h3>
        <p>${s.short}</p>
        <div class="svc-foot">
          <span class="svc-price">${s.price}</span>
          <span class="svc-toggle" aria-hidden="true">+</span>
        </div>
        <div class="svc-details">
          <ul class="svc-items">
            ${s.items.map(i => `<li><span>${i.title}</span><b>${money(i.price)} / ${i.unit}</b></li>`).join('')}
          </ul>
          <div class="mini-note">${s.note}</div>
          <div class="svc-actions" style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn small" data-pick="${s.key}" type="button">Рассчитать</button>
            <button class="btn ghost small" data-order="${s.key}" type="button">Оставить заявку</button>
          </div>
        </div>`;
      grid.appendChild(card);
    });

    grid.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-pick]');
      const order = e.target.closest('[data-order]');
      const card = e.target.closest('.svc');
      if (pick) {
        e.stopPropagation();
        const key = pick.getAttribute('data-pick');
        $('#calcCategory').value = key;
        syncItems(key);
        scrollToCalc();
        return;
      }
      if (order) {
        e.stopPropagation();
        openRequestWithService(order.getAttribute('data-order'));
        return;
      }
      if (card) {
        const open = card.classList.toggle('open');
        card.setAttribute('aria-expanded', String(open));
      }
    });
    grid.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('svc')) {
        e.preventDefault();
        const card = e.target;
        const open = card.classList.toggle('open');
        card.setAttribute('aria-expanded', String(open));
      }
    });
  }
  function scrollToCalc() {
    $('#calculator')?.scrollIntoView({ behavior:'smooth', block:'start' });
    setTimeout(() => toast('Параметры расчёта обновлены'), 350);
  }
  function openRequestWithService(serviceKey) {
    const sel = $('#fService');
    if (sel) sel.value = serviceKey;
    $('#contacts')?.scrollIntoView({ behavior:'smooth', block:'start' });
    setFormStep(1);
    setTimeout(() => $('#fDetail')?.focus(), 500);
    toast('Опишите задачу — и мы посчитаем точно');
  }

  /* ---------------------------------------------------------
     8. СНЕГОУБОРКА: вкладки
     --------------------------------------------------------- */
  const SNOW_TABS = [
    {
      key:'roof', title:'Крыши и наледь', price:'от 250 ₽/м²',
      text:'Снимаем снег и наледь с мягких и жёстких кровель, убираем опасные свесы и сосульки. Работаем с соблюдением требований безопасности, снег спускаем в согласованное место, а не на дорожки и машины.',
      inc:['Осмотр кровли и оценка рисков','Ограждение опасной зоны','Очистка скатов и ендов','Скалывание наледи, обработка реагентами','Вынос снега или сброс в согласованную зону','Фотоотчёт до и после'],
      ext:['Водостоки и снегозадержатели','Тёплый контур, конденсат, протечки','Высотные работы на сложных кровлях','Регулярный регламент после снегопада']
    },
    {
      key:'ground', title:'Участки и дворы', price:'от 90 ₽/м²',
      text:'Убираем снег с участка, въезда, дорожек и парковки. Если нужно — вывозим снег и обрабатываем покрытия реагентами, чтобы не было наледи к приезду хозяев.',
      inc:['Расчистка въезда и парковки','Дорожки, площадки, терраса','Откидывание снега от фасада и окон','Обработка реагентами','Вывоз снега самосвалом','Уборка сосулек с навесов'],
      ext:['Газон и клумбы — аккуратно, без повреждений','Хозпостройки, теплицы, бассейн','Тропинки к техническим зонам','Ночные выезды под утро']
    },
    {
      key:'commercial', title:'Компании и территории', price:'от 60 ₽/м²',
      text:'Обслуживаем парковки, склады, входные группы, территории БЦ, магазинов и производств. Работаем по регламенту или по вызову, в том числе ночью — чтобы объект открылся в чистом виде.',
      inc:['Парковка и подъездные пути','Входные группы и крыльцо','Погрузочные зоны и пандусы','Посыпка против наледи','Вывоз снега по графику','Акт выполненных работ'],
      ext:['Абонемент на сезон с фиксированной ценой','Дежурная бригада на период снегопада','Один ответственный менеджер','Работа в нерабочие часы']
    },
    {
      key:'emergency', title:'Аварийный выезд', price:'15 000 ₽',
      text:'Нужно срочно, потому что снег идёт сейчас, а утром приезжают гости, арендаторы или проверка? Собираем бригаду в течение 3 часов и выезжаем в любое время суток.',
      inc:['Приём заявки круглосуточно','Сбор бригады до 3 часов','Приоритетный выезд в сезон','Очистка критичных зон в первую очередь','Отчёт с фото сразу после работ'],
      ext:['Подключение техники','Вывоз снега в тот же день','Обработка реагентами в комплекте']
    },
    {
      key:'contract', title:'Абонемент на сезон', price:'индивидуально',
      text:'Фиксированная цена за месяц и выезд по регламенту: после каждого снегопада или по графику. Для домов и компаний, которым важно, чтобы объект всегда выглядел ухоженно, без разовых звонков.',
      inc:['Фиксация цены на сезон','Выезд по регламенту или по факту снегопада','Приоритет по времени','Один договор и один счёт','Ежемесячный отчёт по выездам'],
      ext:['Скидка 15–30% к разовым вызовам','Резервная бригада','Хранение инвентаря на объекте']
    }
  ];

  function renderSnow() {
    const tabs = $('#snowTabs'), panels = $('#snowPanels');
    if (!tabs || !panels) return;
    tabs.innerHTML = '';
    SNOW_TABS.forEach((t, i) => {
      const b = el('button', 'snow-tab' + (i === 0 ? ' active' : ''), t.title);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(i === 0));
      b.addEventListener('click', () => {
        $$('.snow-tab', tabs).forEach(x => { x.classList.remove('active'); x.setAttribute('aria-selected', 'false'); });
        b.classList.add('active');
        b.setAttribute('aria-selected', 'true');
        renderPanel(t.key);
      });
      tabs.appendChild(b);
    });
    renderPanel(SNOW_TABS[0].key);

    function renderPanel(key) {
      const t = SNOW_TABS.find(x => x.key === key) || SNOW_TABS[0];
      panels.innerHTML = `
        <div class="snow-panel">
          <h3>${t.title}</h3>
          <div class="price-line">${t.price}</div>
          <p>${t.text}</p>
          <div class="snow-cols">
            <div><b>Что входит в работу</b><ul>${t.inc.map(x => `<li>${x}</li>`).join('')}</ul></div>
            <div><b>Часто добавляют</b><ul>${t.ext.map(x => `<li>${x}</li>`).join('')}</ul></div>
          </div>
          <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap">
            <button class="btn small" type="button" data-snow-pick="${key}">Посчитать по этой услуге</button>
            <button class="btn ghost small" type="button" data-snow-order="1">Оставить заявку на снегоуборку</button>
          </div>
        </div>`;
      panels.querySelector('[data-snow-pick]')?.addEventListener('click', () => {
        $('#calcCategory').value = 'snow';
        syncItems('snow');
        const map = { roof:'snow_roof', ground:'snow_ground', commercial:'snow_parking', emergency:'snow_urgent', contract:'snow_roof' };
        $('#calcItem').value = map[key] || 'snow_roof';
        syncQtyFromItem();
        scrollToCalc();
      });
      panels.querySelector('[data-snow-order]')?.addEventListener('click', () => openRequestWithService('snow'));
    }
  }

  function renderRichDistricts() {
    const box = $('#richDistricts');
    if (!box) return;
    ['Рублёво-Успенское','Новорижское','Ленинградское','Минское','Киевское','Дмитровское','Ярославское','Калужское','Барвиха','Горки-2','Лапино','Ильинское','Жуковка','Николина Гора']
      .forEach(d => box.appendChild(el('span', 'chip', d)));
  }

  /* ---------------------------------------------------------
     9. КАЛЬКУЛЯТОР
     --------------------------------------------------------- */
  function fillCalcSelects() {
    const cat = $('#calcCategory'), zone = $('#calcZone');
    if (!cat || !zone) return;
    cat.innerHTML = orderedServices.map(s => `<option value="${s.key}">${s.icon} ${s.title}</option>`).join('');
    zone.innerHTML = ZONES.map(z => `<option value="${z.key}"${z.key === 'mo_near' ? ' selected' : ''}>${z.name} — ×${z.k.toFixed(2)}</option>`).join('');
    syncItems(cat.value);
  }
  function syncItems(serviceKey) {
    const s = serviceByKey[serviceKey] || orderedServices[0];
    const items = $('#calcItem');
    if (!items) return;
    items.innerHTML = s.items.map(i => `<option value="${i.key}">${i.title} — ${money(i.price)} / ${i.unit}</option>`).join('');
    syncQtyFromItem();
  }
  function syncQtyFromItem() {
    const item = itemByKey[$('#calcItem')?.value];
    if (!item) return;
    const unit = $('#qtyUnit'); if (unit) unit.textContent = item.unit;
    const qty = $('#calcQty');
    if (qty) { qty.min = item.min; qty.max = item.max; qty.step = item.step; qty.value = item.def; }
  }
  function readCalcOptions() {
    return {
      urgent: $('#optUrgent')?.checked || false,
      night: $('#optNight')?.checked || false,
      weekend: $('#optWeekend')?.checked || false,
      brigades: Number($('#calcBrigades')?.value || 2)
    };
  }
  function currentCalc() {
    return calcItem($('#calcItem')?.value, Number($('#calcQty')?.value || 0), $('#calcZone')?.value, readCalcOptions());
  }
  function renderCalc() {
    const r = currentCalc();
    if (!r) return;
    const price = $('#resultPrice'), sub = $('#resultSub'), bd = $('#breakdown'), facts = $('#resultFacts');
    price.textContent = money(r.total);
    price.classList.remove('flash'); void price.offsetWidth; price.classList.add('flash');
    const today = new Date();
    sub.textContent = `${r.item.title} · ${r.quantity} ${r.item.unit} · ${r.zone.name}`;

    bd.innerHTML = r.lines.map(l => `
      <div class="bd-row"><span>${l.label}</span><span>${money(l.value)}</span></div>`).join('') + `
      <div class="bd-row total"><span>Предварительно</span><span>${money(r.total)}</span></div>
      <div class="bd-bar"><i style="width:${clamp(r.margin, 0, 100)}%"></i></div>`;

    facts.innerHTML = `
      <div class="fact"><b>${money(r.low)} – ${money(r.high)}</b><span>диапазон после осмотра</span></div>
      <div class="fact"><b>~${r.hours} ч · ${r.workers} чел.</b><span>оценка состава бригады</span></div>
      <div class="fact"><b>${r.brigades} бр.</b><span>готовы принять задачу</span></div>
      <div class="fact"><b>~${money(Math.ceil(r.total / r.workers / 100) * 100)}</b><span>в час на человека (клиенту)</span></div>`;

    const note = $('#resultNote');
    if (note) {
      const extra = [];
      if (r.zone.k >= 1.45) extra.push('зона дальнего выезда — дорога учтена в коэффициенте');
      if (readCalcOptions().urgent) extra.push('срочный выезд ставим в приоритет, бригада собирается в течение 3 часов');
      if (currentIsRoof()) extra.push('для кровли обязателен осмотр и допуск — цена может измениться после оценки скатности');
      note.innerHTML = 'Это ориентир. В смету могут войти вывоз снега и мусора, расходники, подъём на высоту и работа в стеснённых условиях. ' + (extra.length ? extra.join('. ') + '.' : '');
    }
  }
  function currentIsRoof() {
    const key = $('#calcItem')?.value || '';
    return key === 'snow_roof';
  }
  function calcSummaryText() {
    const r = currentCalc();
    if (!r) return '';
    const o = readCalcOptions();
    return [
      `BOXWAY P&S — предварительный расчёт`,
      `Услуга: ${r.item.title}`,
      `Объём: ${r.quantity} ${r.item.unit}`,
      `Зона: ${r.zone.name} (коэффициент ×${r.zone.k.toFixed(2)})`,
      `Условия: ${[o.urgent && 'срочно', o.night && 'ночь', o.weekend && 'выходной'].filter(Boolean).join(', ') || 'стандарт'}`,
      `Предварительная стоимость: ${money(r.total)} (диапазон ${money(r.low)} – ${money(r.high)})`,
      `Состав: ~${r.hours} ч, ${r.workers} чел., бригад на задачу: ${r.brigades}`,
      `Дата расчёта: ${new Date().toLocaleString('ru-RU')}`
    ].join('\n');
  }
  function bindCalc() {
    const form = $('#calcForm');
    if (!form) return;
    $('#calcCategory')?.addEventListener('change', (e) => { syncItems(e.target.value); renderCalc(); });
    $('#calcItem')?.addEventListener('change', () => { syncQtyFromItem(); renderCalc(); });
    $('#calcQty')?.addEventListener('input', renderCalc);
    $('#calcZone')?.addEventListener('change', renderCalc);
    ['#optUrgent', '#optNight', '#optWeekend'].forEach(s => $(s)?.addEventListener('change', renderCalc));
    $('#calcBrigades')?.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      const out = $('#brigadeOut');
      if (out) out.textContent = v === 1 ? '1 бригада' : (v < 5 ? v + ' бригады' : v + ' бригад');
      renderCalc();
    });
    $$('.stepper button').forEach(b => b.addEventListener('click', () => {
      const input = $('#calcQty');
      if (!input) return;
      const step = Number(input.step || 1);
      input.value = clamp(Number(input.value || 0) + step * Number(b.dataset.step), Number(input.min), Number(input.max));
      renderCalc();
    }));
    form.addEventListener('submit', (e) => { e.preventDefault(); renderCalc(); toast('Расчёт обновлён'); });
    $('#calcCopy')?.addEventListener('click', () => copyText(calcSummaryText(), 'Расчёт скопирован'));
    $('#calcToRequest')?.addEventListener('click', () => {
      const r = currentCalc();
      if (!r) return;
      $('#fService').value = r.item.serviceKey;
      $('#fZone').value = r.zone.key;
      $('#fDetail').value =
        `${r.item.title}, объём ${r.quantity} ${r.item.unit}. ` +
        `Предварительный расчёт с сайта: ${money(r.total)} (${r.zone.name}). ` +
        `${readCalcOptions().urgent ? 'Нужно срочно. ' : ''}Адрес: `;
      $('#contacts')?.scrollIntoView({ behavior:'smooth', block:'start' });
      setFormStep(3);
      setTimeout(() => $('#fDetail')?.focus(), 500);
      toast('Расчёт перенесён в заявку');
    });
  }

  /* ---------------------------------------------------------
     10. ШАГИ РАБОТЫ + ПРОЗРАЧНОСТЬ
     --------------------------------------------------------- */
  function renderSteps() {
    const box = $('#steps');
    if (!box) return;
    const steps = [
      { n:'01', t:'Заявка',        d:'Сайт, бот или звонок. Описываете задачу и адрес.' },
      { n:'02', t:'Расчёт',        d:'Считаем объём, зону и срочность, называем цену.' },
      { n:'03', t:'Согласование',  d:'Фиксируем дату, состав бригады и условия.' },
      { n:'04', t:'Выезд',         d:'Бригада приезжает со своим инвентарём и техникой.' },
      { n:'05', t:'Приёмка',       d:'Показываем результат, вы оплачиваете после приёмки.' }
    ];
    box.innerHTML = steps.map(s => `
      <div class="step reveal">
        <span class="step-num">${s.n}</span>
        <b>${s.t}</b>
        <p>${s.d}</p>
      </div>`).join('');
  }
  function renderMoneyBars() {
    const box = $('#moneyBars');
    if (!box) return;
    const data = [
      { l:'Оплата бригаде за выезд', v:55, c:'linear-gradient(90deg,#ff7a1a,#ffb066)' },
      { l:'Транспорт, топливо, инвентарь', v:18, c:'linear-gradient(90deg,#6fc4ff,#a8ddff)' },
      { l:'Расходники и реагенты', v:9, c:'linear-gradient(90deg,#8c9dff,#c0c9ff)' },
      { l:'Развитие BOXWAY и реклама', v:18, c:'linear-gradient(90deg,#3ecf8e,#8ff0c2)' }
    ];
    box.innerHTML = data.map(d => `
      <div class="bar-row">
        <div class="bar-top"><span>${d.l}</span><b>${d.v}%</b></div>
        <div class="bar"><i data-w="${d.v}" style="background:${d.c}"></i></div>
      </div>`).join('');
  }

  /* ---------------------------------------------------------
     11. ПОРТФОЛИО, ЗОНЫ, FAQ
     --------------------------------------------------------- */
  function renderPortfolio() {
    const grid = $('#portfolioGrid');
    if (!grid) return;
    grid.innerHTML = '';
    const cards = [
      {
        wide:true, num:'ЗИМА · СНЕГОУБОРКА', title:'Крыши и участки в премиальных направлениях',
        text:'Сезонные выезды по домам и коттеджным поселкам: очистка кровли, снятие наледи, расчистка въездов и дорожек, вывоз снега. Работаем ночью, чтобы к утру объект был полностью убран.',
        tags:['Кровля','Наледь','Участок','Вывоз снега','Ночные выезды'],
        kpi:[['180 м²','средняя площадь крыши за выезд'],['3 ч','сбор бригады в аварийном режиме'],['24/7','приём заявок в сезон']]
      },
      {
        num:'ПЕРЕВОЗКИ И ПЕРЕЕЗДЫ', title:'От дивана до офиса',
        text:'Крупногабаритная мебель, отдельные доставки, квартирные и офисные переезды по Москве и области. Своя машина, такелаж, упаковка.',
        tags:['Мебель','Крупный груз','Офисы','Такелаж']
      },
      {
        num:'СТРОЙКА И ОТДЕЛКА', title:'Черновые и чистовые этапы',
        text:'Демонтаж, стяжка, перегородки, электрика, затем штукатурка, обои, покраска и плитка. Один подрядчик на весь цикл.',
        tags:['Демонтаж','Стяжка','ГКЛ','Обои','Плитка','Покраска']
      },
      {
        num:'МОНОЛИТ', title:'Опалубка, армирование, бетон',
        text:'Небольшие монолитные циклы на частных объектах: фундаменты, площадки, бетонные полы, лестницы.',
        tags:['Опалубка','Арматура','Бетон','Фундамент']
      },
      {
        num:'ТЕРРИТОРИИ', title:'Уборка и благоустройство',
        text:'Уборка участков, спил деревьев, заборы, газон, земляные работы. Разовые задачи и регулярное обслуживание.',
        tags:['Уборка','Деревья','Забор','Газон']
      }
    ];
    cards.forEach(c => {
      const card = el('article', 'port-card reveal' + (c.wide ? ' wide' : ''));
      card.innerHTML = `
        <div class="svc-num">${c.num}</div>
        <h3>${c.title}</h3>
        <p>${c.text}</p>
        <div class="tags">${c.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>
        ${c.kpi ? `<div class="port-kpi">${c.kpi.map(k => `<div><b>${k[0]}</b><span>${k[1]}</span></div>`).join('')}</div>` : ''}`;
      grid.appendChild(card);
    });
  }
  function renderZonesGrid() {
    const box = $('#zonesGrid');
    if (!box) return;
    box.innerHTML = ZONES.map(z => `
      <div class="zone-card reveal" style="--zc:${z.color}">
        <b>${z.name}</b>
        <span>${z.areas}</span>
        <div class="zone-k">×${z.k.toFixed(2)}</div>
        <span>${z.note}</span>
      </div>`).join('');
  }
  function renderFaq() {
    const box = $('#faqList');
    if (!box) return;
    const qa = [
      ['Как быстро вы можете приехать?','В сезон снегоуборки — в течение 3 часов при аварийном выезде, плановые работы ставим на ближайшее удобное время. По стройке и переездам обычно выезжаем в течение 1–3 дней после согласования.'],
      ['Почему цена зависит от зоны?','Чем дальше объект от базы, тем больше времени и топлива уходит на дорогу. Коэффициент зоны показывает это заранее и открыто: например, центр Москвы — ×1.35, дальнее Подмосковье — ×1.75.'],
      ['Кто будет работать на объекте?','Наша бригада: парни 17–20 лет, которых мы обучаем на объектах, плюс старший на выезде. Мы не передаём заказы сторонним подрядчикам.'],
      ['Как считается оплата?','Вы платите после приёмки работ. Внутри суммы заложены оплата бригаде, транспорт и расходники — пропорции открыто показаны в блоке «Куда уходит каждый рубль».'],
      ['Работаете ли вы с компаниями и по договору?','Да. Для компаний готовим договор, счёт и акт выполненных работ, можем работать по абонементу с фиксированной ценой на сезон.'],
      ['Что если объект не в списке зон?','Напишите адрес: посчитаем дорогу отдельно и предложим вариант — разовый выезд или ближайшую удобную дату, когда бригада работает рядом.'],
      ['Есть ли допуски на работы на высоте?','Да, все необходимые допуски и организация безопасности на нашей стороне. Для кровли обязательно проводим осмотр и оцениваем риски до начала работ.']
    ];
    box.innerHTML = qa.map(([q, a]) => `
      <div class="faq-item reveal">
        <button class="faq-q" type="button">${q}<i>+</i></button>
        <div class="faq-a"><p>${a}</p></div>
      </div>`).join('');
    box.addEventListener('click', (e) => {
      const q = e.target.closest('.faq-q');
      if (!q) return;
      const item = q.parentElement;
      const a = item.querySelector('.faq-a');
      const isOpen = item.classList.contains('open');
      $$('.faq-item', box).forEach(i => {
        i.classList.remove('open');
        i.querySelector('.faq-a').style.maxHeight = '0px';
      });
      if (!isOpen) {
        item.classList.add('open');
        a.style.maxHeight = a.scrollHeight + 'px';
      }
    });
  }

  /* ---------------------------------------------------------
     12. ФОРМА ЗАЯВКИ (3 шага)
     --------------------------------------------------------- */
  function fillFormSelects() {
    const s = $('#fService'), z = $('#fZone');
    if (s) s.innerHTML = orderedServices.map(x => `<option value="${x.key}">${x.icon} ${x.title}</option>`).join('');
    if (z) z.innerHTML = ZONES.map(x => `<option value="${x.key}"${x.key === 'mo_near' ? ' selected' : ''}>${x.name} — ×${x.k.toFixed(2)}</option>`).join('');
    const d = $('#fDate');
    if (d) {
      const t = new Date(Date.now() + 86400000);
      d.min = new Date().toISOString().slice(0, 10);
      d.value = t.toISOString().slice(0, 10);
    }
  }
  function setFormStep(n) {
    $$('.form-step').forEach(f => f.classList.toggle('is-active', Number(f.dataset.step) === n));
    const bar = $('#formProgressBar'), cnt = $('#formStepCount');
    if (bar) bar.style.width = (n / 3) * 100 + '%';
    if (cnt) cnt.textContent = `Шаг ${n} из 3`;
    const res = $('#formResult'); if (res) res.hidden = true;
  }
  function validateStep(step) {
    const fs = document.querySelector(`.form-step[data-step="${step}"]`);
    if (!fs) return true;
    fs.classList.add('is-invalid');
    const ok = Array.from(fs.querySelectorAll('input[required], textarea[required], select[required]'))
      .every(i => i.type === 'checkbox' ? i.checked : i.value.trim() !== '');
    if (ok) fs.classList.remove('is-invalid');
    else toast('Заполните обязательные поля этого шага');
    return ok;
  }
  function collectRequest() {
    const svc = serviceByKey[$('#fService')?.value];
    const zone = zoneByKey[$('#fZone')?.value] || {};
    const urgent = $('#fUrgent')?.checked ? 'да, в течение суток' : 'планово';
    const calc = currentCalc();
    return {
      service: $('#fService')?.value || '',
      serviceTitle: svc ? svc.title : '—',
      detail: $('#fDetail')?.value.trim() || '—',
      zone: zone.name || '—',
      zoneKey: zone.key || '',
      date: $('#fDate')?.value || '—',
      urgent,
      budget: $('#fBudget')?.value.trim() || 'не указан',
      name: $('#fName')?.value.trim() || '—',
      contact: $('#fContact')?.value.trim() || '—',
      comment: $('#fComment')?.value.trim() || '—',
      calc: calc ? `${money(calc.total)} (${calc.item.title}, ${calc.quantity} ${calc.item.unit})` : ''
    };
  }
  function buildRequestText() {
    const r = collectRequest();
    return [
      `ЗАЯВКА BOXWAY P&S`,
      `Направление: ${r.serviceTitle}`,
      `Детали: ${r.detail}`,
      `Зона: ${r.zone}${r.zoneKey ? '' : ''}`,
      `Дата: ${r.date}`,
      `Срочность: ${r.urgent}`,
      `Бюджет: ${r.budget}`,
      `Имя: ${r.name}`,
      `Контакт: ${r.contact}`,
      `Комментарий: ${r.comment}`,
      r.calc ? `Расчёт с сайта: ${r.calc}` : '',
      `Отправлено: ${new Date().toLocaleString('ru-RU')}`
    ].filter(Boolean).join('\n');
  }

  /* Отправка заявки на сервер. Возвращает {ok, delivered} либо null,
     если сервер не настроен или недоступен — тогда работаем в запасном режиме. */
  async function sendOrderToServer(payload) {
    if (!CONFIG.orderEndpoint) return null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const resp = await fetch(CONFIG.orderEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!resp.ok) return null;
      const data = await resp.json().catch(() => ({}));
      return { ok: true, delivered: Boolean(data && data.delivered) };
    } catch {
      return null;   // сервер выключен или нет сети — не пугаем клиента
    }
  }

  function bindForm() {
    const form = $('#requestForm');
    if (!form) return;
    form.addEventListener('click', (e) => {
      const next = e.target.closest('[data-next]');
      const back = e.target.closest('[data-back]');
      if (next) {
        const cur = Number(next.closest('.form-step').dataset.step);
        if (validateStep(cur)) setFormStep(Number(next.dataset.next));
      }
      if (back) setFormStep(Number(back.dataset.back));
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateStep(3)) return;

      const text = buildRequestText();
      const payload = collectRequest();
      const pre = $('#formResultText'); if (pre) pre.textContent = text;
      $$('.form-step').forEach(f => f.classList.remove('is-active'));
      $('#formResult').hidden = false;
      const bar = $('#formProgressBar'); if (bar) bar.style.width = '100%';
      const cnt = $('#formStepCount'); if (cnt) cnt.textContent = 'Заявка готова';

      const tg = CONFIG.telegramBot || 'https://t.me/boxway_ps_bot';
      const link = tg + (tg.includes('?') ? '&' : '?') + 'text=' + encodeURIComponent(text);
      const a = $('#formSendTg'); if (a) a.setAttribute('href', link);

      const hint = $('#formHint');
      const head = $('#formResult h3');
      const sub = $('#formResult p');
      const btn = form.querySelector('button[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = 'Отправляем…'; }

      const res = await sendOrderToServer(payload);

      if (btn) { btn.disabled = false; btn.textContent = 'Отправить заявку'; }

      if (res && res.delivered) {
        if (head) head.textContent = 'Заявка отправлена';
        if (sub) sub.textContent = 'Мы получили её и свяжемся с вами в течение 15 минут. Копия заявки ниже — на всякий случай.';
        if (hint) hint.textContent = 'Заявка уже у нас. Можно закрыть страницу.';
        toast('Заявка отправлена — мы свяжемся с вами');
      } else if (res) {
        if (head) head.textContent = 'Заявка принята';
        if (sub) sub.textContent = 'Она сохранена, но уведомление могло не уйти. Продублируйте её в Telegram — так надёжнее.';
        if (hint) hint.textContent = 'Нажмите «Отправить в Telegram», чтобы мы точно её увидели.';
        toast('Заявка принята — продублируйте её в Telegram');
      } else {
        if (hint) hint.textContent = 'Отправьте заявку кнопкой ниже или скопируйте текст — данные никуда не ушли без вашего действия.';
        toast('Заявка готова — отправьте её нам');
      }
    });
    $('#formCopy')?.addEventListener('click', () => copyText($('#formResultText')?.textContent || '', 'Заявка скопирована'));
    $('#formReset')?.addEventListener('click', () => {
      form.reset();
      setFormStep(1);
      fillFormSelects();
      toast('Форма очищена');
    });
  }

  /* ---------------------------------------------------------
     13. ВИЗУАЛ: снег, счётчики, reveal, навигация
     --------------------------------------------------------- */
  function initSnowfall() {
    const canvas = $('#snowCanvas');
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    let w, h, flakes = [], raf;
    const reduce = window.innerWidth < 720 ? 0.5 : 1;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      const count = Math.round(clamp((w * h) / 34000, 26, 90) * reduce);
      flakes = Array.from({ length: count }, () => spawn(true));
    }
    function spawn(anywhere) {
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -12,
        r: Math.random() * 2.1 + 0.7,
        vy: Math.random() * 0.55 + 0.28,
        vx: Math.random() * 0.35 - 0.17,
        a: Math.random() * 0.5 + 0.18,
        ph: Math.random() * Math.PI * 2
      };
    }
    function frame(t) {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += f.vx + Math.sin((t || 0) / 2400 + f.ph) * 0.28;
        if (f.y > h + 12) flakes[i] = spawn(false);
        if (f.x < -14) f.x = w + 10;
        if (f.x > w + 14) f.x = -10;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(226,240,255,' + f.a + ')';
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    }
    resize();
    window.addEventListener('resize', resize, { passive:true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else raf = requestAnimationFrame(frame);
    });
    raf = requestAnimationFrame(frame);
  }

  function initCounters() {
    const nodes = $$('[data-count]');
    if (!nodes.length) return;
    const run = (n) => {
      const target = Number(n.dataset.count);
      const suffix = n.dataset.suffix || '';
      const dur = 1100;
      const start = performance.now();
      const step = (now) => {
        const p = clamp((now - start) / dur, 0, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        n.textContent = Math.round(target * eased) + suffix;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    if (!('IntersectionObserver' in window)) { nodes.forEach(run); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (en.isIntersecting) { run(en.target); io.unobserve(en.target); }
      });
    }, { threshold:0.5 });
    nodes.forEach(n => io.observe(n));
  }

  function initReveal() {
    const nodes = $$('.reveal');
    if (!nodes.length) return;
    if (!('IntersectionObserver' in window)) { nodes.forEach(n => n.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en, i) => {
        if (en.isIntersecting) {
          setTimeout(() => en.target.classList.add('in'), Math.min(i * 55, 260));
          io.unobserve(en.target);
        }
      });
    }, { threshold:0.12, rootMargin:'0px 0px -40px 0px' });
    nodes.forEach(n => io.observe(n));
  }

  function initBars() {
    const bars = $$('.bar i');
    if (!bars.length) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          en.target.style.width = en.target.dataset.w + '%';
          io.unobserve(en.target);
        }
      });
    }, { threshold:0.4 });
    bars.forEach(b => io.observe(b));
  }

  function initHeader() {
    const top = $('#top');
    const onScroll = () => top?.classList.toggle('scrolled', window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive:true });

    const burger = $('#burger'), links = $('#navLinks');
    burger?.addEventListener('click', () => {
      const open = links.classList.toggle('open');
      burger.setAttribute('aria-expanded', String(open));
    });
    links?.addEventListener('click', (e) => {
      if (e.target.tagName === 'A') {
        links.classList.remove('open');
        burger?.setAttribute('aria-expanded', 'false');
      }
    });

    // Активный пункт меню
    const sections = $$('main section[id]');
    if ('IntersectionObserver' in window && sections.length) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach(en => {
          if (!en.isIntersecting) return;
          const id = en.target.id;
          $$('#navLinks a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + id));
        });
      }, { rootMargin:'-45% 0px -50% 0px' });
      sections.forEach(s => io.observe(s));
    }
  }

  function initTicker() {
    const track = $('#tickerTrack');
    if (!track) return;
    const phrases = [
      'Снегоуборка крыш и участков', 'Черновые работы', 'Чистовая отделка', 'Монолит',
      'Переезды квартир и офисов', 'Погрузка и разгрузка', 'Такелаж', 'Вывоз снега',
      'Разнорабочие', 'Территории компаний', 'Аварийный выезд 3 часа', 'Москва и МО'
    ];
    const row = phrases.map(p => `<span>${p}</span>`).join('');
    track.innerHTML = row + row; // дублируем для бесшовной прокрутки
  }

  function initLive() {
    const n = $('#liveCount');
    if (!n) return;
    let v = Number(n.textContent) || 7;
    setInterval(() => {
      v = clamp(v + (Math.random() < 0.5 ? -1 : 1), 4, 11);
      n.textContent = String(v);
    }, 6000);
  }

  /* ---------------------------------------------------------
     14. СТАРТ
     --------------------------------------------------------- */
  function init() {
    applyConfig();
    renderServices();
    renderSnow();
    renderRichDistricts();
    fillCalcSelects();
    bindCalc();
    renderSteps();
    renderMoneyBars();
    renderPortfolio();
    renderZonesGrid();
    renderFaq();
    fillFormSelects();
    setFormStep(1);
    bindForm();
    initSnowfall();
    initCounters();
    initHeader();
    initTicker();
    initLive();
    renderCalc();
    // reveal-анимации запускаем последними, чтобы охватить весь сгенерированный контент
    initReveal();
    initBars();
    console.log('%cBOXWAY P&S', 'color:#ff7a1a;font-weight:800;font-size:14px', '— прототип сайта загружен. Ссылки на ботов настраиваются в CONFIG (app.js).');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
