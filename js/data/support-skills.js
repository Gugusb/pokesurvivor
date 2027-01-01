/* Support innate family index derived from G.FIXED_SKILLS and G.Moves.BY_ID. */
(() => {
  const map = {};
  if (G.FIXED_SKILLS && G.Moves?.BY_ID) {
    for (const [dex, id] of Object.entries(G.FIXED_SKILLS)) {
      if (G.Moves.BY_ID[id]?.kind === 'buff') map[dex] = id;
    }
  }
  G.SupportSkillMap = Object.freeze(map);
})();
