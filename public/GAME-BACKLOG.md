# La Grieta — Backlog de ideas vivas

> **Qué es:** lista corta de **ideas de producto aún no cerradas en código** (o solo a medias).  
> Reemplaza la tríada `GAME-STATUS` / `GAME-INTENT` / `GAME-STRATEGY` (retirada 2026-12-23): mucho de aquello ya bajó al refactor FPS (shell vía 3, diálogo, capital hub, tiles/reclamo, soft travel, menú).  
> **Qué no es:** inventario as-is ni estrategia larga. Para look/feel ver [`games/FPS/flavor-status-plus-intent.md`](./games/FPS/flavor-status-plus-intent.md).

**Norte estable (una frase):** país-virtual con piel survival; el FPS es la cara; la web es puente fino (splash → home → JUGAR → capital).

---

## Ya bajó (no reabrir como “idea”)

Tratar como hecho salvo regresión:

- Vía 3 / splash / home corto / JUGAR → capital + `devAuth`
- Soft travel de cuadrantes · N anclas por presencia de tiles
- Mapa / Lore / Billetera in-FPS (bases)
- Diálogo unificado (`LaGrietaDialog`) · máscaras · carteles/tótem lore/ficha Lore · `totemModal` retirado
- Capital hub: slots + ventanilla Trámite v1 (input / confirmar / Ver DNI / archivo)
- Piso 4×4 por facción + gesto de reclamo (`quadrant-tiles` / `claimTile`)
- Menú madre/ESC reordenado (labs atrás; tools construir = admin)
- Flavor intent canónico en `flavor-status-plus-intent.md` (art)

---

## Ideas vivas (evaluar una a una antes de implementar)

Cada ítem: **mantener** (sigue valiendo) · **aparcar** · **matar**.  
Por defecto: *mantener* hasta que digamos lo contrario.

### A · Claridad de sesión

| ID | Idea | Notas |
|----|------|--------|
| **A1** | Chip / modo visible **Demo vs Territorio** | Ex-STRATEGY 0.B. Sin `fpsSessionMode` en código. |
| **A2** | Tip corta 1ª vez en cuadrante | “El piso son 16 tiles…” |
| **A3** | Redirect raíz → FPS (Fase B) | Ex-0.A.3; hoy CTA fuerte alcanza. |

### B · Capital / plaza (más allá del mock)

| ID | Idea | Notas |
|----|------|--------|
| **B1** | Casa / refugio con **curar HP** | Hay mesh/casa; falta verbo curar. |
| **B2** | Mini-mercado / feria **con economía** | Puesto Dialog hoy = sin stock. |
| **B3** | Taller / laburo → **plata** | Copy NPC lo menciona; sin loop. |
| **B4** | NPCs con rutinas básicas | Patrol hive ≠ cola ventanilla / idle puesto. |
| **B5** | Packs flavor por capital (SFX/VFX/props) | Director copy ya; packs gordos no. |

### C · Territorio / mapa

| ID | Idea | Notas |
|----|------|--------|
| **C1** | **Construir** solo post-reclamo (regla explícita UX) | Reclamo existe; formalizar “build después”. |
| **C2** | Mini-mapa personal vs mapa sitio (dos capas claras) | M in-FPS existe; copy/contrato pendiente. |
| **C3** | Tras capturar, consecuencia clara **in-FPS** (no solo toast) | Pintura piso sí; feedback país más fuerte. |
| **C4** | Huella perfil → peso en puja del sitio | INTENT viejo; no cableado 2-ways. |

### D · Identidad / trámites

| ID | Idea | Notas |
|----|------|--------|
| **D1** | Ventanilla **escribe** perfil (2-ways sitio↔FPS) | Hoy 1 vía + flag local + Ver DNI. |
| **D2** | Más trámites (pasaporte / crédito) vía Dialog | Shell listo; contenido no. |

### E · País / absorción (vía 3 restante)

| ID | Idea | Notas |
|----|------|--------|
| **E1** | Perfil / facción mínimo nativo más profundo in-FPS | Billetera + lore parcial. |
| **E2** | Comunidad / chat desde FPS | Aún web. |
| **E3** | Retiro gradual del hub legacy | Cuando E1–E2 existan. |

### F · Aparcados este ciclo (ex-D6 / salidas)

| ID | Idea | Estado |
|----|------|--------|
| **F1** | Avatar / foro fuerte | Aparcado |
| **F2** | Mercado sitio gordo / Mecenas / CheMario al frente | Aparcado |
| **F3** | Rehacer salidas “Volver a La Grieta” (0.E/0.F) | Aparcado — alcanza el actual |
| **F4** | Biblia / brújula / prop mapa físico in-world | Aparcado / nice-to-have |
| **F5** | P.U.T.O. in-FPS | Admin web hoy |

---

## Cómo usar este archivo

1. Antes de un feature: mirar la tabla → ¿sigue vivo?  
2. Si se implementa: mover a “Ya bajó” (una línea).  
3. Si se descarta: tachar o mover a F con “matar”.  
4. No resusitar STATUS/INTENT/STRATEGY enteros; si hace falta feel de art → `flavor-status-plus-intent.md`.

---

*Creado al retirar la tríada GAME-* (2026-12-23). Actualizar al cerrar o aparcar ítems.*
