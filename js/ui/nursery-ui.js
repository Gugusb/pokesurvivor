/* Redesigned Breeding Lodge (8h fixed stay) + 8-Slot Egg Hatchery + Procedural Egg Renderer + Mailbox Egg Gifts. */
G.NurseryUI = (() => {
  G.I18n.add({
    Guardería: "Nursery",
    "Huevos y crianza con amigos": "Breeding & Egg Hatchery",
    "Un hogar para nuevos compañeros": "Breed pairs, hatch eggs & share with friends",
  });
  G.I18n.addChinese({
    Guardería: "孵蛋屋",
    "Huevos y crianza con amigos": "进驻配对、孵蛋小屋与好友赠蛋",
    "Un hogar para nuevos compañeros": "亲本进驻产蛋，孵化专属伙伴",
  });
  const $ = (id) => document.getElementById(id),
    t = (es, en, zh) => G.Server.text(es, en, zh);

  const GROUPS = [
    null,
    ["Monstruo", "Monster", "怪兽"],
    ["Agua 1", "Water 1", "水中 1"],
    ["Bicho", "Bug", "虫"],
    ["Volador", "Flying", "飞行"],
    ["Campo", "Field", "陆上"],
    ["Hada", "Fairy", "妖精"],
    ["Planta", "Grass", "植物"],
    ["Humanoide", "Human-like", "人型"],
    ["Agua 3", "Water 3", "水中 3"],
    ["Mineral", "Mineral", "矿物"],
    ["Amorfo", "Amorphous", "不定形"],
    ["Agua 2", "Water 2", "水中 2"],
    ["Ditto", "Ditto", "百变怪"],
    ["Dragón", "Dragon", "龙"],
    ["Desconocido", "Undiscovered", "未发现"],
  ];

  // Distinct main shell tone + complementary spot tone for all 18 elemental types.
  const TYPE_EGG_PALETTE = {
    normal:   { light: "#f7f4ec", mid: "#dfd9c8", dark: "#a89f8b", spot: "#b99c72" },
    fire:     { light: "#ffe6d4", mid: "#ff9d6c", dark: "#c94b28", spot: "#ffe169" },
    water:    { light: "#ddf4ff", mid: "#6bc3ff", dark: "#276fb8", spot: "#aef2ff" },
    grass:    { light: "#e2f8dc", mid: "#7ad673", dark: "#2e8442", spot: "#f4d35e" },
    electric: { light: "#fff9d2", mid: "#ffd84d", dark: "#c98c10", spot: "#ff8c2e" },
    ice:      { light: "#ecfcff", mid: "#96e6f5", dark: "#3e97b8", spot: "#ffffff" },
    fighting: { light: "#ffe0d6", mid: "#e07058", dark: "#8f2c22", spot: "#f5c26b" },
    poison:   { light: "#f2dcff", mid: "#b66be0", dark: "#662896", spot: "#68f0a4" },
    ground:   { light: "#f7e7cc", mid: "#d4a36a", dark: "#87582a", spot: "#6e4720" },
    flying:   { light: "#eaf2ff", mid: "#9cbfff", dark: "#4e72b8", spot: "#ffffff" },
    psychic:  { light: "#ffe0f0", mid: "#ff7cb8", dark: "#b03272", spot: "#a9e8ff" },
    bug:      { light: "#eef7d0", mid: "#a7cc4e", dark: "#5c7d1a", spot: "#f08c42" },
    rock:     { light: "#f0e8d8", mid: "#baa986", dark: "#6e5f45", spot: "#8c6239" },
    ghost:    { light: "#e5dcff", mid: "#856ad1", dark: "#412b7d", spot: "#ff80d5" },
    dragon:   { light: "#e2e6ff", mid: "#707eff", dark: "#30369e", spot: "#ff6b6b" },
    dark:     { light: "#dcd8e0", mid: "#6f6478", dark: "#2c2433", spot: "#f5b841" },
    steel:    { light: "#eef4f8", mid: "#aabccc", dark: "#5c6f82", spot: "#6ee2ff" },
    fairy:    { light: "#ffe6f6", mid: "#ff9ed6", dark: "#b84f8e", spot: "#fff099" },
  };

  let current = null,
    view = null,
    busy = false,
    poll = null,
    activeTab = "lodge",
    selectedEggId = null,
    draftPartnerDex = null,
    hatchReport = null,
    token = 0,
    pickerModal = null,
    giftModal = null;

  const el = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const mon = (d) => (G.DEX_BY[d] ? G.T(G.DEX_BY[d].name) : "#" + d);
  const groupName = (g) => (GROUPS[g] ? t(...GROUPS[g]) : "#" + g);
  const groupText = (d) =>
    G.NurseryRules.groups(d)
      .map((g) => groupName(g))
      .join(" / ");
  const formatClock = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600),
      m = Math.floor(s / 60) % 60,
      sec = s % 60;
    return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };

  // Distinct SVG pattern for each of the 15 Egg Groups (clipped to egg silhouette).
  function eggPatternMarkup(groupId, spot) {
    switch (Number(groupId)) {
      case 1: // Monster: jagged claw/scale chevrons
        return `<path d="M12 46 L26 36 L38 46 L50 34 L62 46 L76 36 L88 46 L88 60 L76 50 L62 60 L50 48 L38 60 L26 50 L12 60 Z" fill="${spot}" opacity=".78"/>
                <path d="M22 78 L36 68 L50 78 L64 68 L78 78 L78 88 L22 88 Z" fill="${spot}" opacity=".62"/>`;
      case 2: // Water 1: gentle ocean waves
        return `<path d="M8 52 Q22 42 36 52 T64 52 T92 52 L92 64 Q78 54 64 64 T36 64 T8 64 Z" fill="${spot}" opacity=".76"/>
                <path d="M10 78 Q25 69 40 78 T70 78 T94 78 L94 89 Q78 80 64 89 T36 89 T10 89 Z" fill="${spot}" opacity=".62"/>
                <circle cx="34" cy="34" r="4.2" fill="${spot}" opacity=".65"/><circle cx="66" cy="30" r="3" fill="${spot}" opacity=".55"/>`;
      case 3: // Bug: hexagonal carapace honeycomb
        return `<polygon points="34,30 43,35 43,45 34,50 25,45 25,35" fill="${spot}" opacity=".75"/>
                <polygon points="62,42 71,47 71,57 62,62 53,57 53,47" fill="${spot}" opacity=".8"/>
                <polygon points="36,64 46,70 46,81 36,87 26,81 26,70" fill="${spot}" opacity=".7"/>
                <polygon points="66,74 74,79 74,88 66,93 58,88 58,79" fill="${spot}" opacity=".65"/>`;
      case 4: // Flying: feather plume swooshes
        return `<path d="M16 58 Q36 28 74 34 Q46 44 26 66 Z" fill="${spot}" opacity=".78"/>
                <path d="M26 84 Q50 56 86 58 Q58 68 38 92 Z" fill="${spot}" opacity=".72"/>
                <path d="M20 38 Q36 22 56 22 Q40 30 28 44 Z" fill="${spot}" opacity=".55"/>`;
      case 5: // Field: classic organic spotted egg
        return `<ellipse cx="32" cy="44" rx="10" ry="12" transform="rotate(-16 32 44)" fill="${spot}" opacity=".78"/>
                <ellipse cx="66" cy="56" rx="12" ry="9" transform="rotate(20 66 56)" fill="${spot}" opacity=".82"/>
                <ellipse cx="42" cy="82" rx="11" ry="8" transform="rotate(-8 42 82)" fill="${spot}" opacity=".7"/>
                <circle cx="62" cy="28" r="5.5" fill="${spot}" opacity=".65"/>`;
      case 6: // Fairy: 4-point stars & petal blossoms
        return `<path d="M36 28 L39 38 L49 41 L39 44 L36 54 L33 44 L23 41 L33 38 Z" fill="${spot}" opacity=".86"/>
                <path d="M68 54 L70.5 62 L78 64.5 L70.5 67 L68 75 L65.5 67 L58 64.5 L65.5 62 Z" fill="${spot}" opacity=".84"/>
                <path d="M34 74 L36 80 L42 82 L36 84 L34 90 L32 84 L26 82 L32 80 Z" fill="${spot}" opacity=".74"/>
                <circle cx="62" cy="34" r="4" fill="${spot}" opacity=".65"/>`;
      case 7: // Grass: leaves & curling vine
        return `<path d="M22 66 Q44 38 78 44 Q58 64 22 66 Z" fill="${spot}" opacity=".78"/>
                <path d="M74 78 Q50 58 24 84 Q50 96 74 78 Z" fill="${spot}" opacity=".72"/>
                <path d="M32 30 Q48 20 62 32 Q46 38 32 30 Z" fill="${spot}" opacity=".64"/>`;
      case 8: // Human-like: symmetric diamond chevrons
        return `<polygon points="50,24 64,42 50,60 36,42" fill="${spot}" opacity=".76"/>
                <polygon points="24,58 36,74 24,90 12,74" fill="${spot}" opacity=".72"/>
                <polygon points="76,58 88,74 76,90 64,74" fill="${spot}" opacity=".72"/>`;
      case 9: // Water 3: spiral shells & coral bubbles
        return `<path d="M34 46 C34 38 46 38 46 46 C46 56 26 56 26 44 C26 30 52 30 52 46" fill="none" stroke="${spot}" stroke-width="4.2" stroke-linecap="round" opacity=".82"/>
                <path d="M64 76 C64 70 73 70 73 76 C73 84 57 84 57 74 C57 64 78 64 78 76" fill="none" stroke="${spot}" stroke-width="3.8" stroke-linecap="round" opacity=".78"/>
                <circle cx="70" cy="38" r="4.5" fill="${spot}" opacity=".65"/><circle cx="30" cy="80" r="5" fill="${spot}" opacity=".65"/>`;
      case 10: // Mineral: faceted crystal polygons
        return `<polygon points="32,26 48,38 38,58 20,46" fill="${spot}" opacity=".78"/>
                <polygon points="66,40 84,56 70,74 54,56" fill="${spot}" opacity=".82"/>
                <polygon points="44,68 62,84 44,98 28,84" fill="${spot}" opacity=".72"/>`;
      case 11: // Amorphous: wispy phantom swirls
        return `<path d="M18 44 C34 26 52 56 76 34 C66 56 44 46 28 62 Z" fill="${spot}" opacity=".76"/>
                <path d="M22 78 C42 62 60 88 84 70 C74 90 48 86 30 96 Z" fill="${spot}" opacity=".72"/>
                <circle cx="52" cy="28" r="4" fill="${spot}" opacity=".55"/>`;
      case 12: // Water 2: overlapping fish scale arcs
        return `<path d="M16 48 A14 14 0 0 0 44 48 A14 14 0 0 0 72 48 A14 14 0 0 0 100 48" fill="none" stroke="${spot}" stroke-width="4.5" opacity=".82"/>
                <path d="M6 68 A14 14 0 0 0 34 68 A14 14 0 0 0 62 68 A14 14 0 0 0 90 68" fill="none" stroke="${spot}" stroke-width="4.5" opacity=".78"/>
                <path d="M18 88 A14 14 0 0 0 46 88 A14 14 0 0 0 74 88" fill="none" stroke="${spot}" stroke-width="4.5" opacity=".68"/>`;
      case 13: // Ditto: soft glossy gel drops
        return `<path d="M24 44 Q32 28 44 38 Q56 46 46 58 Q32 64 24 44 Z" fill="${spot}" opacity=".76"/>
                <path d="M56 66 Q68 54 78 66 Q84 82 68 86 Q52 84 56 66 Z" fill="${spot}" opacity=".8"/>
                <ellipse cx="34" cy="82" rx="10" ry="6" fill="${spot}" opacity=".68"/>`;
      case 14: // Dragon: royal dragon scales & crest
        return `<path d="M50 20 L62 40 L50 52 L38 40 Z" fill="${spot}" opacity=".84"/>
                <path d="M20 56 Q35 44 50 56 Q65 44 80 56 L72 74 Q50 62 28 74 Z" fill="${spot}" opacity=".78"/>
                <path d="M26 84 Q50 72 74 84 L66 98 Q50 90 34 98 Z" fill="${spot}" opacity=".68"/>`;
      case 15: // Undiscovered: celestial rings & arcane runes
      default:
        return `<ellipse cx="50" cy="58" rx="34" ry="11" transform="rotate(-18 50 58)" fill="none" stroke="${spot}" stroke-width="4" opacity=".84"/>
                <circle cx="50" cy="58" r="9" fill="none" stroke="${spot}" stroke-width="3.2" opacity=".82"/>
                <circle cx="50" cy="58" r="3.5" fill="${spot}" opacity=".9"/>
                <circle cx="28" cy="36" r="3" fill="${spot}" opacity=".75"/><circle cx="72" cy="80" r="3" fill="${spot}" opacity=".75"/>`;
    }
  }

  let svgUid = 0;
  function renderEggNode(egg, size = 76) {
    const types = egg?.types?.length
      ? egg.types
      : (G.DEX_BY?.[egg?.dex]?.types || ["normal"]).slice(0, 2);
    const primaryPal = TYPE_EGG_PALETTE[types[0]] || TYPE_EGG_PALETTE.normal;
    const secondaryPal = types[1] ? TYPE_EGG_PALETTE[types[1]] : null;
    const spotColor = secondaryPal ? secondaryPal.mid : primaryPal.spot;
    const groupId = egg?.eggGroup || G.NurseryRules.primaryEggGroup(egg?.dex || 25);
    const shiny = !!egg?.shiny;
    const uid = "egg" + ++svgUid;

    const wrap = el("div", null, "egg-art" + (shiny ? " is-shiny" : ""));
    wrap.style.width = size + "px";
    wrap.style.height = Math.round(size * 1.16) + "px";
    wrap.dataset.type = types[0];
    wrap.dataset.eggGroup = String(groupId);
    wrap.dataset.shiny = String(shiny);

    const shellPath =
      "M50 8 C71 8 86 38 86 67 C86 92 71 106 50 106 C29 106 14 92 14 67 C14 38 29 8 50 8 Z";

    wrap.innerHTML = `
      <svg viewBox="0 0 100 116" width="${size}" height="${Math.round(size * 1.16)}" aria-hidden="true">
        <defs>
          <radialGradient id="${uid}-shell" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stop-color="${primaryPal.light}"/>
            <stop offset="56%" stop-color="${primaryPal.mid}"/>
            <stop offset="100%" stop-color="${primaryPal.dark}"/>
          </radialGradient>
          <linearGradient id="${uid}-shine" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff9b8" stop-opacity="0.72"/>
            <stop offset="38%" stop-color="#ff8ce8" stop-opacity="0.34"/>
            <stop offset="72%" stop-color="#7cf6ff" stop-opacity="0.46"/>
            <stop offset="100%" stop-color="#ffe66d" stop-opacity="0.68"/>
          </linearGradient>
          <clipPath id="${uid}-clip">
            <path d="${shellPath}"/>
          </clipPath>
        </defs>
        ${shiny ? `<ellipse cx="50" cy="60" rx="44" ry="50" fill="url(#${uid}-shine)" opacity="0.52" class="egg-shiny-aura"/>` : ""}
        <ellipse cx="50" cy="108" rx="28" ry="5.5" fill="#060f1c" opacity="0.48"/>
        <path d="${shellPath}" fill="url(#${uid}-shell)" stroke="${shiny ? "#ffe67a" : "#0b1a2a"}" stroke-width="${shiny ? "3.2" : "2.4"}"/>
        <g clip-path="url(#${uid}-clip)">
          ${eggPatternMarkup(groupId, spotColor)}
          ${shiny ? `<path d="${shellPath}" fill="url(#${uid}-shine)" opacity="0.42"/>` : ""}
          <ellipse cx="36" cy="30" rx="11" ry="18" transform="rotate(-18 36 30)" fill="#ffffff" opacity="${shiny ? "0.52" : "0.34"}"/>
          <circle cx="30" cy="22" r="4" fill="#ffffff" opacity="0.65"/>
        </g>
        ${
          shiny
            ? `<g class="egg-shiny-stars" fill="#fff7b8">
                 <path d="M16 24 L18 30 L24 32 L18 34 L16 40 L14 34 L8 32 L14 30 Z"/>
                 <path d="M84 28 L86 33 L91 35 L86 37 L84 42 L82 37 L77 35 L82 33 Z"/>
                 <path d="M82 86 L83.5 90 L87.5 91.5 L83.5 93 L82 97 L80.5 93 L76.5 91.5 L80.5 90 Z"/>
                 <path d="M18 84 L19.5 88 L23.5 89.5 L19.5 91 L18 95 L16.5 91 L12.5 89.5 L16.5 88 Z"/>
               </g>`
            : ""
        }
      </svg>
    `;
    return wrap;
  }

  function pokemonFigure(dex, role, shiny = false, onPick = null) {
    const figure = el(
      "figure",
      null,
      "nursery-mon" + (onPick ? " is-pickable" : "") + (!G.DEX_BY[dex] ? " empty" : ""),
    );
    figure.append(el("span", role, "nursery-role"));
    if (!G.DEX_BY[dex]) {
      figure.append(
        el("div", "＋", "nursery-empty-mon"),
        el("figcaption", t("Elegir Pokémon", "Select Pokémon", "点击选择宝可梦")),
      );
      if (onPick) figure.onclick = onPick;
      return figure;
    }
    figure.dataset.dex = dex;
    figure.dataset.shiny = String(!!shiny);
    figure.style.setProperty("--mon-color", G.U.TYPE_COLOR[G.DEX_BY[dex].types[0]] || "#5cb5ff");
    const meta = G.Sprites.animMeta(dex, "Idle");
    const scale = Math.max(
      1,
      Math.min(4, Math.floor(150 / (meta?.w || 50)), Math.floor(110 / (meta?.ay || 32))),
    );
    const cv = G.UI.spriteCanvas(dex, 168, 136, { scale, hero: true, shiny });
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", mon(dex));
    figure.append(cv, el("figcaption", (shiny ? "★ " : "") + mon(dex)));
    const metaRow = el("div", null, "nursery-mon-meta");
    const types = el("div", null, "nursery-types");
    types.innerHTML = G.UI.typeChips(G.DEX_BY[dex].types);
    metaRow.append(types, el("small", groupText(dex), "nursery-group-chip"));
    figure.append(metaRow);
    if (onPick) figure.onclick = onPick;
    return figure;
  }

  function button(text, fn, cls = "") {
    const b = el("button", text, "btn small " + cls);
    b.type = "button";
    b.disabled = busy;
    b.onclick = () => execute(fn);
    return b;
  }

  function message(text, bad = false) {
    const m = $("nursery-message");
    if (!m) return;
    m.textContent = text;
    m.style.color = bad ? "#ffb0b8" : "#9fe6be";
  }

  async function execute(fn) {
    if (busy) return;
    busy = true;
    document.querySelectorAll("#nursery-body button").forEach((b) => (b.disabled = true));
    try {
      await fn();
      await refresh();
      await G.Social.refreshPresence();
    } catch (e) {
      message(e.message, true);
    } finally {
      busy = false;
      if (view) render();
    }
  }

  async function refresh() {
    const ownToken = token,
      r = await G.Server.api(
        "/nursery" + (current ? "?owner=" + encodeURIComponent(current) : ""),
      );
    if (ownToken !== token) return;
    view = r;
    if (view.eggs?.length) {
      if (!selectedEggId || !view.eggs.some((e) => e.id === selectedEggId)) {
        selectedEggId = view.eggs[0].id;
      }
    } else {
      selectedEggId = null;
    }
    render();
  }

  async function open(owner = null, initialTab = null) {
    if (!G.DB.online || G.DB.mode !== "server") {
      G.UI.toast(
        t(
          "Inicia sesión en una cuenta del servidor para criar.",
          "Sign in to a server account to use the nursery.",
          "请登录自建账号使用孵蛋屋；游客和旧本地账号不能孵蛋。",
        ),
        5000,
      );
      return;
    }
    current = owner;
    view = null;
    hatchReport = null;
    draftPartnerDex = null;
    if (initialTab) activeTab = initialTab;
    else if (owner) activeTab = "lodge";
    token++;
    G.UI.show("scr-nursery", true);
    message(t("Cargando…", "Loading…", "正在载入…"));
    $("nursery-body").replaceChildren();
    try {
      await G.Server.flush();
      await refresh();
      message("");
    } catch (e) {
      message(e.message, true);
    }
  }

  function closeModal(ref) {
    if (ref && ref.parentNode) ref.remove();
  }

  // Intuitive visual Pokémon Picker Modal with search, Type filter, Egg Group filter, Shiny toggle, and sorting.
  function openMonPickerModal({ title, compatibleWith = null, friend = false, onSelect }) {
    closeModal(pickerModal);
    const ownedList = Object.keys(G.DB.save.owned || {})
      .map(Number)
      .filter((d) => {
        if (!G.DEX_BY[d] || !G.NurseryRules.groups(d).length) return false;
        if (compatibleWith != null && !G.NurseryRules.compatible(compatibleWith, d, friend))
          return false;
        return true;
      });

    const overlay = el("div", null, "nursery-modal-overlay");
    const dialog = el("div", null, "nursery-modal nursery-picker-modal");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");

    const head = el("div", null, "nursery-modal-head");
    const titleBox = el("div");
    titleBox.append(
      el("h3", title),
      el(
        "small",
        compatibleWith != null
          ? t(
              `Mostrando solo Pokémon compatibles con ${mon(compatibleWith)}`,
              `Showing only Pokémon compatible with ${mon(compatibleWith)}`,
              `已自动筛出与 ${mon(compatibleWith)}（${groupText(compatibleWith)}）兼容的宝可梦`,
            )
          : t(
              "Elige un progenitor de tu colección; los progenitores Shiny aportan +1% de probabilidad Shiny cada uno.",
              "Pick a parent from your collection; each Shiny parent adds +1% Shiny egg chance.",
              "从已拥有宝可梦中选择亲本；父本或母本每有 1 只闪光体，后代闪光概率 +1%。",
            ),
      ),
    );
    const closeBtn = el("button", "×", "btn small ghost");
    closeBtn.type = "button";
    closeBtn.onclick = () => {
      closeModal(pickerModal);
      pickerModal = null;
    };
    head.append(titleBox, closeBtn);

    // Filter controls
    const filters = el("div", null, "nursery-filter-bar");
    const search = el("input", null, "field nursery-filter-search");
    search.type = "search";
    search.placeholder = t("Nombre o #Pokédex…", "Name or #Dex…", "搜索名称或图鉴号…");

    const typeSel = el("select", null, "field nursery-filter-select");
    typeSel.append(new Option(t("Todos los tipos", "All types", "全部属性"), ""));
    for (const [k, label] of Object.entries(G.U.TYPE_NAME || {})) {
      typeSel.append(new Option(G.T(label), k));
    }

    const groupSel = el("select", null, "field nursery-filter-select");
    groupSel.append(new Option(t("Todos los grupos", "All egg groups", "全部蛋组"), ""));
    for (let g = 1; g <= 15; g++) {
      groupSel.append(new Option(groupName(g), String(g)));
    }

    const sortSel = el("select", null, "field nursery-filter-select");
    sortSel.append(
      new Option(t("Orden: #Pokédex", "Sort: #Dex", "排序：图鉴号"), "dex"),
      new Option(t("Orden: IV medio", "Sort: Avg IV", "排序：平均 IV"), "iv"),
      new Option(t("Orden: Shiny primero", "Sort: Shiny first", "排序：闪光优先"), "shiny"),
    );

    const shinyWrap = el("label", null, "nursery-filter-check");
    const shinyOnly = el("input");
    shinyOnly.type = "checkbox";
    shinyWrap.append(shinyOnly, el("span", t("Solo Shiny ★", "Shiny only ★", "仅看闪光 ★")));

    const countBadge = el("span", "", "nursery-filter-count");
    filters.append(search, typeSel, groupSel, sortSel, shinyWrap, countBadge);

    const grid = el("div", null, "nursery-mon-grid");

    function avgIv(d) {
      const iv = G.MonProgression.normalizeIV(G.DB.save.owned[d]?.iv);
      return iv.reduce((a, b) => a + b, 0) / iv.length;
    }

    function renderGrid() {
      const q = search.value.trim().toLowerCase();
      const ty = typeSel.value;
      const gp = Number(groupSel.value) || 0;
      const onlySh = shinyOnly.checked;
      const sort = sortSel.value;

      const list = ownedList
        .filter((d) => {
          const info = G.DEX_BY[d];
          if (q && !(mon(d).toLowerCase().includes(q) || String(d).includes(q) || info.name.toLowerCase().includes(q)))
            return false;
          if (ty && !info.types.includes(ty)) return false;
          if (gp && !G.NurseryRules.groups(d).includes(gp)) return false;
          if (onlySh && !G.DB.ownsShiny(d)) return false;
          return true;
        })
        .sort((a, b) => {
          if (sort === "iv") return avgIv(b) - avgIv(a) || a - b;
          if (sort === "shiny") return (G.DB.ownsShiny(b) ? 1 : 0) - (G.DB.ownsShiny(a) ? 1 : 0) || avgIv(b) - avgIv(a) || a - b;
          return a - b;
        });

      countBadge.textContent = t(`${list.length} disponibles`, `${list.length} found`, `共 ${list.length} 只`);
      grid.replaceChildren();
      if (!list.length) {
        grid.append(
          el(
            "p",
            t("No hay Pokémon que coincidan con el filtro.", "No Pokémon match these filters.", "没有符合筛选条件的宝可梦。"),
            "nursery-empty-note",
          ),
        );
        return;
      }
      for (const d of list.slice(0, 120)) {
        const shiny = G.DB.ownsShiny(d);
        const iv = G.MonProgression.normalizeIV(G.DB.save.owned[d]?.iv);
        const mean = (iv.reduce((a, b) => a + b, 0) / iv.length).toFixed(1);
        const hi = iv.filter((v) => v >= 29).length;
        const card = el("button", null, "nursery-pick-card" + (shiny ? " is-shiny" : ""));
        card.type = "button";
        card.dataset.dex = String(d);

        const top = el("div", null, "npc-top");
        top.append(el("small", "#" + d, "npc-dex"));
        if (shiny) top.append(el("span", "★ +1%", "npc-shiny-pill"));

        const cv = G.UI.spriteCanvas(d, 76, 66, { scale: 2, hero: true, shiny });
        const nameEl = el("b", mon(d), "npc-name");
        const typesEl = el("div", null, "nursery-types");
        typesEl.innerHTML = G.UI.typeChips(G.DEX_BY[d].types);
        const grpEl = el("small", groupText(d), "npc-groups");
        const ivEl = el(
          "small",
          `IV ${mean}` + (hi ? ` · ${hi}项≥29` : ""),
          "npc-iv",
        );

        card.append(top, cv, nameEl, typesEl, grpEl, ivEl);
        card.onclick = () => {
          closeModal(pickerModal);
          pickerModal = null;
          onSelect(d);
        };
        grid.append(card);
      }
      if (list.length > 120) {
        grid.append(
          el(
            "p",
            t("Usa la búsqueda o los filtros para ver más Pokémon.", "Refine search or filters to see more Pokémon.", "结果较多，仅展示前 120 只，请通过搜索或筛选缩小范围。"),
            "nursery-empty-note",
          ),
        );
      }
    }

    search.oninput = renderGrid;
    typeSel.onchange = renderGrid;
    groupSel.onchange = renderGrid;
    sortSel.onchange = renderGrid;
    shinyOnly.onchange = renderGrid;

    dialog.append(head, filters, grid);
    overlay.append(dialog);
    overlay.onclick = (e) => {
      if (e.target === overlay) {
        closeModal(pickerModal);
        pickerModal = null;
      }
    };
    document.body.append(overlay);
    pickerModal = overlay;
    renderGrid();
    search.focus();
  }

  function openGiftFriendModal(egg) {
    closeModal(giftModal);
    const friends = (G.Social?.friends || []).filter((f) => f.status === "ok");
    const overlay = el("div", null, "nursery-modal-overlay");
    const dialog = el("div", null, "nursery-modal nursery-gift-modal");
    const head = el("div", null, "nursery-modal-head");
    const left = el("div");
    left.append(
      el("h3", t("Regalar huevo a un amigo", "Gift Egg to a Friend", "赠送宝可梦蛋给好友")),
      el(
        "small",
        t(
          `El huevo irá al buzón del amigo · Hoy: ${view.eggGiftsSentToday}/${view.eggGiftsDailyLimit}`,
          `Delivered to friend's mailbox · Today: ${view.eggGiftsSentToday}/${view.eggGiftsDailyLimit}`,
          `赠送后对方将在好友邮箱中收到这颗蛋 · 今日已赠 ${view.eggGiftsSentToday}/${view.eggGiftsDailyLimit} 次`,
        ),
      ),
    );
    const closeBtn = el("button", "×", "btn small ghost");
    closeBtn.type = "button";
    closeBtn.onclick = () => {
      closeModal(giftModal);
      giftModal = null;
    };
    head.append(left, closeBtn);

    const preview = el("div", null, "nursery-gift-preview");
    preview.append(
      renderEggNode(egg, 56),
      el(
        "div",
        `${mon(egg.dex)} ${t("Huevo", "Egg", "的蛋")}${egg.shiny ? " ★" : ""} · ${groupName(egg.eggGroup)}`,
      ),
    );

    const list = el("div", null, "nursery-friend-pick-list");
    if (!friends.length) {
      list.append(
        el(
          "p",
          t("Aún no tienes amigos aceptados.", "No accepted friends yet.", "暂无已添加的好友，请先在好友栏添加好友。"),
          "nursery-empty-note",
        ),
      );
    } else {
      for (const f of friends) {
        const row = el("div", null, "fr-row nursery-friend-pick-row");
        row.append(el("b", f.name));
        const sendBtn = el("button", t("Enviar", "Send", "确认赠送"), "btn small gold");
        sendBtn.type = "button";
        sendBtn.onclick = () => {
          closeModal(giftModal);
          giftModal = null;
          execute(async () => {
            await G.Server.socialAction("/nursery/egg/gift", { id: egg.id, uid: f.uid });
            message(
              t(
                `Huevo enviado al buzón de ${f.name}.`,
                `Egg sent to ${f.name}'s mailbox.`,
                `已将宝可梦蛋赠送至 ${f.name} 的邮箱！`,
              ),
            );
          });
        };
        row.append(sendBtn);
        list.append(row);
      }
    }

    dialog.append(head, preview, list);
    overlay.append(dialog);
    overlay.onclick = (e) => {
      if (e.target === overlay) {
        closeModal(giftModal);
        giftModal = null;
      }
    };
    document.body.append(overlay);
    giftModal = overlay;
  }

  function renderHatchReportBanner() {
    if (!hatchReport) return null;
    const card = el("section", null, "nursery-report-card");
    if (hatchReport.kind === "hatched") {
      const iv = G.MonProgression.normalizeIV(hatchReport.iv);
      const labels = ["HP", "ATK", "DEF", "SPA", "SPD", "SPE", "AGI", "STA"];
      const left = el("div", null, "nursery-report-mon");
      left.append(G.UI.spriteCanvas(hatchReport.dex, 112, 96, { scale: 3, hero: true, shiny: !!hatchReport.shiny }));
      const right = el("div", null, "nursery-report-info");
      right.append(
        el(
          "h3",
          (hatchReport.shiny ? "★ " : "") +
            t("¡Huevo eclosionado! ", "Egg Hatched! ", "孵化成功！") +
            mon(hatchReport.dex),
        ),
      );
      const ivGrid = el("div", null, "nursery-iv-grid");
      iv.forEach((v, i) => {
        const inh = (hatchReport.inherited || []).includes(i);
        const pill = el("span", `${labels[i]} ${v}`, "nursery-iv-pill" + (inh ? " inherited" : "") + (v >= 29 ? " high" : ""));
        ivGrid.append(pill);
      });
      right.append(ivGrid);
      const extras = [];
      if (hatchReport.shiny) extras.push(t("¡Variocolor!", "Shiny!", "★ 闪光宝可梦！"));
      if (hatchReport.mega) extras.push(t("Megapiedra: ", "Mega Stone: ", "附赠 Mega 石：") + hatchReport.mega);
      if (hatchReport.zUnlocked) extras.push(t("Cristal Z desbloqueado", "Z Crystal unlocked", "解锁 Z 招式"));
      if (extras.length) right.append(el("p", extras.join(" · "), "nursery-report-extras"));
      const dismiss = el("button", t("Cerrar", "Dismiss", "知道了"), "btn small ghost");
      dismiss.type = "button";
      dismiss.onclick = () => {
        hatchReport = null;
        render();
      };
      card.append(left, right, dismiss);
    } else if (hatchReport.kind === "recycled") {
      card.append(
        el(
          "p",
          t(
            `Huevo reciclado: +${hatchReport.coins} Monedas Pokémon.`,
            `Egg recycled: +${hatchReport.coins} Poké Coins.`,
            `回收成功，获得 +${hatchReport.coins} 宝可梦币！`,
          ),
        ),
      );
    }
    return card;
  }

  function renderLodgeTab(body) {
    const own = view.owner === G.Social.uid;
    const offset = view.now - Date.now();
    const h = view.hatch;

    // Active 8-hour breeding stay panel
    if (h) {
      const stage = el("section", null, "nursery-stage nursery-stay-active");
      stage.dataset.offset = offset;
      stage.dataset.started = h.started;
      stage.dataset.ends = h.ends;
      const shinyPct = Math.round(G.NurseryRules.shinyChance(h.shiny, h.partnerShiny) * 100);

      const pair = el("div", null, "nursery-pair-row");
      pair.append(
        pokemonFigure(h.dex, t("Madre / Principal", "Mother / Primary", "母本（后代种属）"), h.shiny),
      );

      const center = el("div", null, "nursery-stay-center");
      center.append(
        renderEggNode({ dex: h.dex, shiny: false }, 74),
        el("span", t("Estancia fija 8h", "Fixed 8h Stay", "固定进驻 8 小时"), "nursery-pill"),
        el(
          "span",
          t(`Prob. Shiny +${shinyPct}%`, `Shiny chance +${shinyPct}%`, `闪光遗传概率 +${shinyPct}%`),
          "nursery-pill shiny" + (shinyPct > 0 ? " lit" : ""),
        ),
        el("div", "", "nursery-clock nursery-stay-clock"),
      );
      const prog = el("progress", null, "nursery-progress nursery-stay-progress");
      prog.max = 100;
      prog.value = 0;
      center.append(
        prog,
        el(
          "small",
          t(
            "La estancia de 8h no se puede acortar. Al terminar recibirás un huevo en la incubadora.",
            "The 8h stay cannot be shortened. Finishing produces an Egg in your Hatchery.",
            "进驻时间固定为 8 小时不可缩短；结束后将获得宝可梦蛋并放入孵蛋小屋。",
          ),
          "note",
        ),
      );
      const claimBtn = button(
        t("🥚 Recoger huevo", "🥚 Collect Egg", "🥚 领取宝可梦蛋"),
        async () => {
          const r = await G.Server.socialAction("/nursery/claim", { id: h.id });
          if (r?.egg) {
            selectedEggId = r.egg.id;
            activeTab = "hatchery";
            message(
              t(
                `¡Huevo obtenido! Guardado en tu incubadora (${r.egg.shiny ? "★ Shiny" : groupName(r.egg.eggGroup)}).`,
                `Egg obtained! Stored in your Hatchery (${r.egg.shiny ? "★ Shiny" : groupName(r.egg.eggGroup)}).`,
                `获得 ${mon(r.egg.dex)} 的蛋${r.egg.shiny ? "（★ 闪光蛋！）" : ""}，已放入孵蛋小屋！`,
              ),
            );
          }
        },
        "gold nursery-claim nursery-stay-claim",
      );
      claimBtn.dataset.ends = h.ends;
      claimBtn.disabled = busy || h.ends > view.now;
      center.append(claimBtn);

      pair.append(
        center,
        pokemonFigure(
          h.partner,
          h.friend
            ? t(`Padre · ${h.guestName}`, `Father · ${h.guestName}`, `父本 · 好友 ${h.guestName}`)
            : t("Padre / Pareja", "Father / Partner", "父本（配对亲本）"),
          h.partnerShiny,
        ),
      );
      stage.append(pair);
      body.append(stage);
    } else {
      // Idle pairing setup stage
      const stage = el("section", null, "nursery-stage nursery-setup-stage");
      const motherDex = view.dex;
      const motherShiny = !!view.shiny;
      if (
        draftPartnerDex &&
        (!motherDex || !G.NurseryRules.compatible(motherDex, draftPartnerDex, !own))
      ) {
        draftPartnerDex = null;
      }
      const partnerShiny = draftPartnerDex ? G.DB.ownsShiny(draftPartnerDex) : false;
      const shinyPct = motherDex && draftPartnerDex
        ? Math.round(G.NurseryRules.shinyChance(motherShiny, partnerShiny) * 100)
        : motherDex
          ? Math.round(G.NurseryRules.shinyChance(motherShiny, false) * 100)
          : 0;

      const pair = el("div", null, "nursery-pair-row");

      // Mother slot
      const motherCol = el("div", null, "nursery-slot-col");
      const openMotherPicker = own
        ? () =>
            openMonPickerModal({
              title: t("Elegir progenitor principal (Madre)", "Choose Primary Parent (Mother)", "选择进驻母本（决定后代种属）"),
              onSelect: (d) => {
                draftPartnerDex = null;
                execute(() => G.Server.socialAction("/nursery/primary", { dex: d }));
              },
            })
        : null;
      motherCol.append(
        pokemonFigure(
          motherDex,
          own
            ? t("母本 / 主亲本", "Mother / Primary", "母本（决定后代种属）")
            : t(`主亲本 · ${view.name}`, `Primary · ${view.name}`, `房主母本 · ${view.name}`),
          motherShiny,
          openMotherPicker,
        ),
      );
      if (own) {
        const row = el("div", null, "row wrap nursery-slot-actions");
        const pickBtn = el(
          "button",
          motherDex ? t("Cambiar madre", "Change Mother", "更换母本") : t("Elegir madre", "Pick Mother", "筛选并选择母本"),
          "btn small gold nursery-pick-mother",
        );
        pickBtn.type = "button";
        pickBtn.onclick = openMotherPicker;
        row.append(pickBtn);
        if (motherDex) {
          row.append(
            button(t("Retirar", "Remove", "撤下"), () => {
              draftPartnerDex = null;
              return G.Server.socialAction("/nursery/primary", { dex: null });
            }, "ghost"),
          );
        }
        motherCol.append(row);
      }

      // Center pairing preview & Start Stay button
      const center = el("div", null, "nursery-stay-center");
      if (motherDex) {
        center.append(renderEggNode({ dex: motherDex, shiny: false }, 68));
      } else {
        center.append(el("div", "🏡", "nursery-center-emblem"));
      }
      center.append(
        el("span", t("Estancia fija: 8 horas", "Fixed Stay: 8 hours", "进驻时间：固定 8 小时"), "nursery-pill"),
        el(
          "span",
          t(`Prob. Shiny: +${shinyPct}%`, `Shiny bonus: +${shinyPct}%`, `闪光遗传：+${shinyPct}%（每只闪光亲本 +1%）`),
          "nursery-pill shiny" + (shinyPct > 0 ? " lit" : ""),
        ),
      );
      if (motherDex) {
        center.append(
          el(
            "small",
            t(
              `Tiempo de incubación del huevo: ${G.NurseryRules.hatchHours(motherDex)}h (${groupText(motherDex)})`,
              `Resulting egg hatch time: ${G.NurseryRules.hatchHours(motherDex)}h (${groupText(motherDex)})`,
              `产出蛋预计孵化时长：${G.NurseryRules.hatchHours(motherDex)} 小时（${groupText(motherDex)}）`,
            ),
            "note",
          ),
        );
      }
      const startBtn = button(
        t("💖 Iniciar estancia (8h)", "💖 Start 8h Stay", "💖 开始进驻小屋（8 小时）"),
        () =>
          G.Server.socialAction("/nursery/start", {
            owner: view.owner,
            epoch: view.epoch,
            dex: draftPartnerDex,
          }),
        "gold nursery-start-stay",
      );
      startBtn.disabled = busy || !motherDex || !draftPartnerDex || (!own && !view.invited);
      center.append(startBtn);

      // Father / Partner slot
      const partnerCol = el("div", null, "nursery-slot-col");
      const canPickPartner = !!motherDex && (own || view.invited);
      const openPartnerPicker = canPickPartner
        ? () =>
            openMonPickerModal({
              title: t("Elegir pareja compatible (Padre)", "Choose Compatible Partner (Father)", "选择兼容父本"),
              compatibleWith: motherDex,
              friend: !own,
              onSelect: (d) => {
                draftPartnerDex = d;
                render();
              },
            })
        : null;
      partnerCol.append(
        pokemonFigure(
          draftPartnerDex,
          own
            ? t("Padre / Pareja", "Father / Partner", "父本（配对亲本）")
            : t("Tu Pokémon", "Your Pokémon", "你的配对宝可梦"),
          partnerShiny,
          openPartnerPicker,
        ),
      );
      const pRow = el("div", null, "row wrap nursery-slot-actions");
      const pickPBtn = el(
        "button",
        draftPartnerDex
          ? t("Cambiar padre", "Change Father", "更换父本")
          : t("Elegir padre", "Pick Father", "筛选并选择父本"),
        "btn small " + (canPickPartner ? "gold" : "ghost") + " nursery-pick-partner",
      );
      pickPBtn.type = "button";
      pickPBtn.disabled = !canPickPartner;
      if (openPartnerPicker) pickPBtn.onclick = openPartnerPicker;
      pRow.append(pickPBtn);
      partnerCol.append(pRow);

      pair.append(motherCol, center, partnerCol);
      stage.append(pair);
      body.append(stage);

      // Invite friends to co-breed if own primary is placed
      if (own && motherDex) {
        const invBox = el("section", null, "nursery-subcard");
        invBox.append(
          el("h3", t("Invitar amigos a criar juntos (5 IV heredados)", "Invite Friends to Co-Breed (5 Inherited IVs)", "邀请好友合育（双方各得 1 颗蛋，继承 5 项个体值）")),
        );
        const friends = (G.Social?.friends || []).filter((f) => f.status === "ok");
        if (!friends.length) {
          invBox.append(el("p", t("Añade amigos para criar juntos.", "Add friends to co-breed together.", "添加好友后可邀请对方一起进驻小屋。"), "note"));
        } else {
          const row = el("div", null, "row wrap");
          for (const f of friends) {
            const sent = (view.invitedFriends || []).includes(f.uid);
            const b = button(
              sent ? `${f.name} ✓` : t(`Invitar a ${f.name}`, `Invite ${f.name}`, `邀请 ${f.name}`),
              () => G.Server.socialAction("/nursery/invite", { uid: f.uid }),
              sent ? "ghost" : "",
            );
            row.append(b);
          }
          invBox.append(row);
        }
        body.append(invBox);
      }
    }

    // Participating friend stays (if player joined a friend's lodge)
    if (own && view.participating?.length) {
      const partBox = el("section", null, "nursery-subcard");
      partBox.append(el("h3", t("Estancias con amigos", "Friend Co-Breeding Stays", "参与中的好友小屋进驻")));
      for (const ph of view.participating) {
        const row = el("div", null, "fr-row nursery-part-row");
        row.append(
          el("span", `${mon(ph.dex)} × ${mon(ph.partner)}`),
          el("span", ph.ends <= view.now ? t("¡Listo!", "Ready!", "可领取蛋") : formatClock(ph.ends - view.now), "nursery-pill"),
        );
        const cb = button(
          t("Recoger huevo", "Collect Egg", "领取宝可梦蛋"),
          async () => {
            const r = await G.Server.socialAction("/nursery/claim", { id: ph.id });
            if (r?.egg) {
              selectedEggId = r.egg.id;
              activeTab = "hatchery";
              message(t("Huevo añadido a tu incubadora.", "Egg added to your Hatchery.", `已领取 ${mon(r.egg.dex)} 的蛋并放入孵蛋小屋！`));
            }
          },
          "gold",
        );
        cb.disabled = busy || ph.ends > view.now;
        row.append(cb);
        partBox.append(row);
      }
      body.append(partBox);
    }
  }

  function renderHatcheryTab(body) {
    const eggs = view.eggs || [];
    const maxEggs = view.maxEggs || G.NurseryRules.MAX_EGGS;
    const offset = view.now - Date.now();
    const incubatingEgg = eggs.find((e) => e.status === "incubating") || null;

    // Quick banner if incoming egg gifts are waiting in mailbox
    if (view.eggGiftsInbox?.length) {
      const mailBar = el("section", null, "nursery-mail-banner");
      mailBar.append(
        el(
          "strong",
          t(
            `📬 Tienes ${view.eggGiftsInbox.length} huevo(s) regalado(s) en el buzón`,
            `📬 ${view.eggGiftsInbox.length} gifted Egg(s) waiting in your mailbox`,
            `📬 邮箱中有 ${view.eggGiftsInbox.length} 颗好友赠送的宝可梦蛋`,
          ),
        ),
      );
      const list = el("div", null, "nursery-mail-items");
      for (const g of view.eggGiftsInbox) {
        const item = el("div", null, "nursery-mail-chip");
        item.append(
          renderEggNode(g, 36),
          el("span", `${g.name} → ${mon(g.dex)}${g.shiny ? " ★" : ""}`),
          button(
            t("Recibir", "Claim", "放入小屋"),
            async () => {
              const r = await G.Server.socialAction("/nursery/egg-gifts/claim", { id: g.id });
              if (r?.egg) selectedEggId = r.egg.id;
              message(t("Huevo recibido en la incubadora.", "Egg moved to Hatchery.", `已将 ${g.name} 赠送的宝可梦蛋放入孵蛋小屋！`));
            },
            "gold",
          ),
        );
        list.append(item);
      }
      mailBar.append(list);
      body.append(mailBar);
    }

    const layout = el("div", null, "nursery-hatchery-layout");

    // Left: 8-Slot Egg Shelf
    const shelf = el("section", null, "nursery-egg-shelf");
    const shelfHead = el("div", null, "nursery-shelf-head");
    shelfHead.append(
      el("h3", t(`Incubadora de huevos (${eggs.length}/${maxEggs})`, `Egg Hatchery (${eggs.length}/${maxEggs})`, `孵蛋小屋（${eggs.length} / ${maxEggs}）`)),
      el(
        "small",
        t(
          "1 huevo incubando a la vez · -1h por ciclo completo de expedición",
          "1 egg incubating at a time · -1h per completed Expedition cycle",
          "同时仅可孵化 1 颗蛋 · 远征每完成 1 个周期加速 1 小时",
        ),
        "note",
      ),
    );
    shelf.append(shelfHead);

    const grid = el("div", null, "nursery-egg-grid");
    for (let i = 0; i < maxEggs; i++) {
      const egg = eggs[i];
      if (!egg) {
        const emptySlot = el("div", null, "nursery-egg-slot empty");
        emptySlot.append(el("span", "○", "nes-empty-ico"), el("small", t("Vacío", "Empty", "空位")));
        grid.append(emptySlot);
        continue;
      }
      const isSel = egg.id === selectedEggId;
      const isInc = egg.status === "incubating";
      const isReady = isInc && egg.incubateEnds <= view.now;
      const slot = el(
        "button",
        null,
        "nursery-egg-slot" +
          (isSel ? " selected" : "") +
          (isInc ? " incubating" : "") +
          (isReady ? " ready" : "") +
          (egg.shiny ? " is-shiny" : ""),
      );
      slot.type = "button";
      slot.dataset.eggId = egg.id;
      slot.append(renderEggNode(egg, 64));
      slot.append(el("b", (egg.shiny ? "★ " : "") + mon(egg.dex), "nes-name"));
      const badge = el(
        "small",
        isReady
          ? t("¡Listo!", "Ready!", "可破壳!")
          : isInc
            ? formatClock(egg.incubateEnds - view.now)
            : `${Math.round(egg.hatchMs / 3600000)}h · ${groupName(egg.eggGroup)}`,
        "nes-status" + (isInc ? " nursery-egg-clock" : ""),
      );
      if (isInc) {
        badge.dataset.ends = egg.incubateEnds;
        badge.dataset.offset = offset;
      }
      slot.append(badge);
      slot.onclick = () => {
        selectedEggId = egg.id;
        render();
      };
      grid.append(slot);
    }
    shelf.append(grid);

    // Right: Egg Inspector & Action Panel
    const inspector = el("aside", null, "nursery-egg-inspector");
    const sel = eggs.find((e) => e.id === selectedEggId) || null;
    if (!sel) {
      inspector.append(
        el("div", "🥚", "nei-empty-ico"),
        el("h3", t("Sin huevo seleccionado", "No Egg Selected", "尚未选中宝可梦蛋")),
        el(
          "p",
          t(
            "Coloca dos Pokémon compatibles en la cabaña de crianza durante 8 horas para obtener un huevo.",
            "Place a compatible pair in the Breeding Lodge for 8 hours to obtain an Egg.",
            "在「进驻小屋」安排一对兼容宝可梦进驻 8 小时即可获得蛋，也可接收好友赠送的蛋。",
          ),
          "note",
        ),
      );
    } else {
      const isInc = sel.status === "incubating";
      const isReady = isInc && sel.incubateEnds <= view.now;
      inspector.append(renderEggNode(sel, 108));
      const title = el("h3", `${sel.shiny ? "★ " : ""}${mon(sel.dex)} ${t("· Huevo", "Egg", "的蛋")}`);
      inspector.append(title);

      const tags = el("div", null, "nei-tags");
      const typesDiv = el("div", null, "nursery-types");
      typesDiv.innerHTML = G.UI.typeChips(sel.types);
      tags.append(typesDiv, el("span", groupName(sel.eggGroup), "nursery-pill"));
      if (sel.shiny) tags.append(el("span", t("★ Huevo Shiny", "★ Shiny Egg", "★ 闪光蛋"), "nursery-pill shiny lit"));
      inspector.append(tags);

      const meta = el("div", null, "nei-meta");
      const hours = Math.round(sel.hatchMs / 3600000);
      const sourceTxt =
        sel.source === "gift"
          ? t(`Regalo de ${sel.fromName || "amigo"}`, `Gift from ${sel.fromName || "friend"}`, `好友赠送 · ${sel.fromName || "好友"}`)
          : sel.source === "friend_nursery"
            ? t(`Crianza con ${sel.fromName || "amigo"}`, `Co-bred with ${sel.fromName || "friend"}`, `好友合育 · ${sel.fromName || "好友"}`)
            : t("Cabaña de crianza", "Breeding Lodge", "进驻小屋产蛋");
      meta.append(
        el("p", `${t("Tiempo de eclosión", "Hatch duration", "基础孵化时长")}：${hours} ${t("horas", "hours", "小时")}`),
        el("p", `${t("Origen", "Source", "蛋的来源")}：${sourceTxt}`),
        el(
          "p",
          t(
            "Los IV y la condición Shiny ya quedaron fijados al generarse el huevo.",
            "Offspring IVs & Shiny status were locked when this Egg formed.",
            "该蛋的个体值与闪光判定在生成时已锁定，破壳后揭晓。",
          ),
          "note",
        ),
      );
      inspector.append(meta);

      if (isInc) {
        const incBox = el("div", null, "nei-inc-box");
        incBox.dataset.offset = offset;
        incBox.dataset.started = sel.incubateStarted;
        incBox.dataset.ends = sel.incubateEnds;
        const pct = Math.max(
          0,
          Math.min(100, ((view.now - sel.incubateStarted) / Math.max(1, sel.incubateEnds - sel.incubateStarted)) * 100),
        );
        const clock = el(
          "div",
          isReady
            ? t("¡Listo para eclosionar!", "Ready to hatch!", "孵化完成，可以破壳收获！")
            : t("Eclosiona en ", "Hatches in ", "距离破壳：") + formatClock(sel.incubateEnds - view.now),
          "nursery-clock nei-clock",
        );
        clock.dataset.ends = sel.incubateEnds;
        clock.dataset.offset = offset;
        const bar = el("progress", null, "nursery-progress nei-progress");
        bar.max = 100;
        bar.value = pct;
        incBox.append(clock, bar);
        inspector.append(incBox);
      }

      const actions = el("div", null, "nei-actions");
      if (isInc) {
        const hatchBtn = button(
          t("✨ Eclosionar", "✨ Hatch Pokémon", "✨ 破壳收获"),
          async () => {
            const r = await G.Server.socialAction("/nursery/egg/hatch", { id: sel.id }, true);
            if (r?.report) hatchReport = r.report;
            message(t("¡Nuevo compañero obtenido!", "New companion hatched!", `孵化成功！获得 ${mon(sel.dex)}！`));
          },
          "gold nursery-egg-hatch-btn",
        );
        hatchBtn.dataset.ends = sel.incubateEnds;
        hatchBtn.disabled = busy || !isReady;
        actions.append(hatchBtn);
      } else {
        const incBtn = button(
          t("🔥 Empezar a incubar", "🔥 Start Incubating", "🔥 开始孵化"),
          async () => {
            await G.Server.socialAction("/nursery/egg/incubate", { id: sel.id });
            message(t("Incubación iniciada.", "Incubation started.", `已开始孵化 ${mon(sel.dex)} 的蛋！`));
          },
          "gold nursery-egg-incubate-btn",
        );
        if (incubatingEgg) {
          incBtn.disabled = true;
          incBtn.title = t("Solo puedes incubar 1 huevo a la vez.", "Only 1 egg can incubate at a time.", "当前已有正在孵化的蛋，同一时间只能孵化一颗蛋。");
        }
        actions.append(incBtn);
      }

      const recycleBtn = button(
        t("🪙 Reciclar (500–2000)", "🪙 Recycle (500–2000)", "🪙 回收（返还 500–2000 币）"),
        async () => {
          if (
            !confirm(
              t(
                `¿Reciclar este huevo por 500–2000 Monedas Pokémon?`,
                `Recycle this Egg for 500–2000 Poké Coins?`,
                `确定回收这颗 ${mon(sel.dex)} 的蛋吗？将返还 500–2000 宝可梦币。`,
              ),
            )
          )
            return;
          const r = await G.Server.socialAction("/nursery/egg/recycle", { id: sel.id }, true);
          if (r?.report) hatchReport = r.report;
          message(
            t(
              `Reciclado: +${r?.report?.coins || 0} Monedas Pokémon.`,
              `Recycled: +${r?.report?.coins || 0} Poké Coins.`,
              `回收成功，获得 +${r?.report?.coins || 0} 宝可梦币！`,
            ),
          );
        },
        "ghost nursery-egg-recycle-btn",
      );
      actions.append(recycleBtn);

      if (!isInc) {
        const remainingGifts = Math.max(0, (view.eggGiftsDailyLimit || 2) - (view.eggGiftsSentToday || 0));
        const giftBtn = el(
          "button",
          t(`🎁 Regalar (${remainingGifts}/${view.eggGiftsDailyLimit || 2})`, `🎁 Gift (${remainingGifts}/${view.eggGiftsDailyLimit || 2})`, `🎁 赠送好友（今日余 ${remainingGifts}/${view.eggGiftsDailyLimit || 2}）`),
          "btn small nursery-egg-gift-btn",
        );
        giftBtn.type = "button";
        giftBtn.disabled = busy || remainingGifts <= 0;
        giftBtn.onclick = () => openGiftFriendModal(sel);
        actions.append(giftBtn);
      }

      inspector.append(actions);
    }

    layout.append(shelf, inspector);
    body.append(layout);
  }

  function render() {
    if (!view) return;
    const body = $("nursery-body");
    if (!body) return;
    const own = view.owner === G.Social.uid;
    $("nursery-title").textContent = own
      ? t("Guardería e Incubadora", "Breeding & Hatchery", "孵蛋屋")
      : t(`Guardería de ${view.name}`, `${view.name}'s Nursery`, `${view.name} 的孵蛋屋`);

    body.replaceChildren();

    // Top bar: tab switcher (own nursery) or return button (friend's nursery)
    const topBar = el("div", null, "nursery-tabbar");
    if (own) {
      const stayBadge = view.hatch
        ? view.hatch.ends <= view.now
          ? t("¡Listo!", "Ready!", "可领蛋")
          : t("8h en curso", "In progress", "进驻中")
        : t("Libre", "Idle", "空闲");
      const eggCount = (view.eggs || []).length;
      const hatchReady = (view.eggs || []).some(
        (e) => e.status === "incubating" && e.incubateEnds <= view.now,
      );

      const tabLodge = el("button", null, "nursery-tab" + (activeTab === "lodge" ? " active" : ""));
      tabLodge.type = "button";
      tabLodge.dataset.tab = "lodge";
      tabLodge.append(
        el("span", t("🏡 Cabaña de crianza", "🏡 Breeding Lodge", "🏡 进驻小屋")),
        el("small", stayBadge, "nt-badge" + (view.hatch && view.hatch.ends <= view.now ? " hot" : "")),
      );
      tabLodge.onclick = () => {
        activeTab = "lodge";
        render();
      };

      const tabHatchery = el("button", null, "nursery-tab" + (activeTab === "hatchery" ? " active" : ""));
      tabHatchery.type = "button";
      tabHatchery.dataset.tab = "hatchery";
      tabHatchery.append(
        el("span", t("🥚 Incubadora", "🥚 Egg Hatchery", "🥚 孵蛋小屋")),
        el(
          "small",
          `${eggCount}/${view.maxEggs || 8}` + (hatchReady ? " ✦" : ""),
          "nt-badge" + (hatchReady || view.eggGiftsInbox?.length ? " hot" : ""),
        ),
      );
      tabHatchery.onclick = () => {
        activeTab = "hatchery";
        render();
      };

      topBar.append(tabLodge, tabHatchery);
    } else {
      const backMine = el("button", t("← Volver a mi guardería", "← Back to my Nursery", "← 返回我的孵蛋屋"), "btn small ghost");
      backMine.type = "button";
      backMine.onclick = () => open(null, "lodge");
      topBar.append(backMine);
    }
    body.append(topBar);

    const banner = renderHatchReportBanner();
    if (banner) body.append(banner);

    if (!own || activeTab === "lodge") renderLodgeTab(body);
    else renderHatcheryTab(body);

    clocks();
  }

  function clocks() {
    if (!G.UI.isOpen("scr-nursery") || !view) return;
    // Update 8h stay progress & clock
    document.querySelectorAll(".nursery-stay-active").forEach((stage) => {
      const offset = Number(stage.dataset.offset) || 0,
        start = Number(stage.dataset.started) || 0,
        end = Number(stage.dataset.ends) || 0,
        now = Date.now() + offset;
      const pct = Math.max(0, Math.min(100, ((now - start) / Math.max(1, end - start)) * 100));
      const ready = now >= end;
      const bar = stage.querySelector(".nursery-stay-progress");
      if (bar) bar.value = pct;
      const clk = stage.querySelector(".nursery-stay-clock");
      if (clk) {
        clk.textContent = ready
          ? t("¡Estancia completada! Recoge tu huevo.", "Stay finished! Collect your Egg.", "8 小时进驻完成，可以领取宝可梦蛋！")
          : t("Tiempo restante: ", "Time remaining: ", "距离进驻结束：") + formatClock(end - now);
      }
      const btn = stage.querySelector(".nursery-stay-claim");
      if (btn) btn.disabled = busy || !ready;
    });

    // Update Hatchery egg clocks
    document.querySelectorAll(".nursery-egg-clock, .nei-clock").forEach((c) => {
      const ends = Number(c.dataset.ends) || 0,
        offset = Number(c.dataset.offset) || 0,
        rem = ends - (Date.now() + offset);
      const isDetail = c.classList.contains("nei-clock");
      c.textContent =
        rem <= 0
          ? isDetail
            ? t("¡Listo para eclosionar!", "Ready to hatch!", "孵化完成，可以破壳收获！")
            : t("¡Listo!", "Ready!", "可破壳!")
          : (isDetail ? t("Eclosiona en ", "Hatches in ", "距离破壳：") : "") + formatClock(rem);
    });
    document.querySelectorAll(".nei-inc-box").forEach((box) => {
      const offset = Number(box.dataset.offset) || 0,
        start = Number(box.dataset.started) || 0,
        end = Number(box.dataset.ends) || 0,
        now = Date.now() + offset;
      const bar = box.querySelector(".nei-progress");
      if (bar) bar.value = Math.max(0, Math.min(100, ((now - start) / Math.max(1, end - start)) * 100));
    });
    document.querySelectorAll(".nursery-egg-hatch-btn").forEach((b) => {
      const ends = Number(b.dataset.ends) || 0,
        offset = view ? view.now - Date.now() : 0;
      b.disabled = busy || ends > Date.now() + offset;
    });
  }

  // Friends Mailbox (#fr-inbox): renders daily gifts, breeding invites, AND incoming gifted Eggs!
  function renderInbox() {
    const box = $("fr-inbox"),
      e = G.Social.extras;
    if (!box) return;
    box.replaceChildren();
    const eggGifts = e.eggGifts || { sentCount: 0, limit: 2, inbox: [] };
    box.append(
      el(
        "p",
        t("Regalos diarios: ", "Daily gifts: ", "今日送礼：") +
          e.gifts.sent.length +
          "/10 · " +
          t("Huevos regalados hoy: ", "Egg gifts today: ", "今日赠蛋：") +
          eggGifts.sentCount +
          "/" +
          (eggGifts.limit || 2),
        "note",
      ),
    );
    for (const eg of eggGifts.inbox || []) {
      const row = el("div", null, "fr-row egg-gift-inbox");
      row.append(
        renderEggNode(eg, 34),
        el(
          "span",
          `${eg.name} · ${mon(eg.dex)} ${t("Huevo", "Egg", "的蛋")}${eg.shiny ? " ★" : ""} (${groupName(eg.eggGroup)})`,
        ),
      );
      const b = el(
        "button",
        t("Recibir huevo", "Claim egg", "领取到孵蛋小屋"),
        "btn small gold egg-gift-claim",
      );
      b.type = "button";
      b.onclick = async () => {
        b.disabled = true;
        try {
          await G.Server.socialAction("/nursery/egg-gifts/claim", { id: eg.id });
          G.UI.toast(
            t(
              `Huevo de ${mon(eg.dex)} guardado en tu incubadora.`,
              `${mon(eg.dex)} Egg added to your Hatchery.`,
              `已领取 ${eg.name} 赠送的 ${mon(eg.dex)} 蛋，已放入孵蛋小屋！`,
            ),
            4000,
          );
          await G.Social.refreshPresence();
          renderInbox();
        } catch (err) {
          G.UI.toast(err.message, 5000);
          b.disabled = false;
        }
      };
      row.append(b);
      box.append(row);
    }
    for (const invite of e.nurseryInvites || []) {
      const row = el("div", null, "fr-row nursery-invitation");
      row.append(el("span", invite.name + " · " + mon(invite.dex)));
      const b = el(
        "button",
        t("Ver invitación de crianza", "View breeding invite", "查看进驻邀请"),
        "btn small gold",
      );
      b.type = "button";
      b.onclick = () => open(invite.owner, "lodge");
      row.append(b);
      box.append(row);
    }
    for (const gift of e.gifts.inbox || []) {
      const row = el("div", null, "fr-row gift-inbox");
      row.append(el("span", gift.name + " · " + t("Regalo", "Gift", "礼物")));
      const b = el(
        "button",
        t("Recoger regalo", "Claim gift", "领取礼物"),
        "btn small gold gift-claim",
      );
      b.type = "button";
      b.onclick = async () => {
        b.disabled = true;
        try {
          const r = await G.Server.socialAction("/gifts/claim", { id: gift.id }, true);
          G.UI.toast(rewardText(r.report), 4000);
          await G.Social.refreshPresence();
          renderInbox();
        } catch (err) {
          G.UI.toast(err.message, 5000);
          b.disabled = false;
        }
      };
      row.append(b);
      box.append(row);
    }
  }

  function rewardText(r) {
    return (
      t("Recibido: ", "Received: ", "获得：") +
      [
        r.coins ? t("Monedas ", "Coins ", "宝可梦币 ") + r.coins : "",
        r.tickets ? t("Cupones ", "Tickets ", "抽奖券 ") + r.tickets : "",
        r.gems ? t("Gemas ", "Gems ", "特性宝石 ") + r.gems : "",
      ]
        .filter(Boolean)
        .join(" · ")
    );
  }

  function notify(extras) {
    if (!G.Social?.uid) return;
    const key = "ps.nursery-notices." + G.Social.uid;
    let seen = [];
    try {
      seen = JSON.parse(localStorage.getItem(key) || "[]");
    } catch {}
    const unseenInv = (extras.nurseryInvites || []).filter(
      (i) => !seen.includes("inv:" + i.owner + ":" + i.epoch),
    );
    const unseenEgg = (extras.eggGifts?.inbox || []).filter(
      (g) => !seen.includes("egg:" + g.id),
    );
    if (unseenInv.length) {
      G.UI.toast(
        unseenInv.map((i) => i.name).join("、") +
          " · " +
          t("te invita a criar. Revisa Amigos.", "invited you to breed. Check Friends.", "邀请你一起进驻孵蛋屋，请到好友栏查看。"),
        6000,
      );
    }
    if (unseenEgg.length) {
      G.UI.toast(
        unseenEgg.map((g) => g.name).join("、") +
          " · " +
          t("te regaló un huevo. Revisa tu buzón.", "gifted you an Egg! Check your mailbox.", "赠送了你一颗宝可梦蛋，请在好友邮箱或孵蛋小屋查收！"),
        6000,
      );
    }
    if (unseenInv.length || unseenEgg.length) {
      try {
        localStorage.setItem(
          key,
          JSON.stringify(
            [
              ...seen,
              ...unseenInv.map((i) => "inv:" + i.owner + ":" + i.epoch),
              ...unseenEgg.map((g) => "egg:" + g.id),
            ].slice(-200),
          ),
        );
      } catch {}
    }
  }

  function init() {
    $("nursery-back").onclick = () => {
      token++;
      current = null;
      closeModal(pickerModal);
      closeModal(giftModal);
      pickerModal = null;
      giftModal = null;
      G.MenuUI.open();
    };
    setInterval(clocks, 1000);
    poll = setInterval(() => {
      if (G.UI.isOpen("scr-nursery") && !busy)
        refresh().catch((e) => message(e.message, true));
    }, 30000);
  }

  return { init, open, notify, renderInbox, renderEggNode, TYPE_EGG_PALETTE };
})();
