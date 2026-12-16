# Contrato — gov_building × capitales faccionales

**Estado:** betatest in-game (2026-12-16).  
**Fuente visual:** `MUNICIPIOS.html` v5 (solo Group; sin pasto/sol/CRT).  
**Código:** `00-identity.js` + `36-gov-building.js` + spawn en `buildQuadrantLevel`.  
**Pose capital:** `(20, -35)` rotY=`π/2` (puerta mira −X). Puerta portal → `tutorial`.

## Mapa canónico (keys internos → rol → capital)

| variant (código) | rol UI / lore | Capital | Facción | place id | Cuadrante (site) |
|------------------|---------------|---------|---------|----------|------------------|
| `middle` | **municipio** | Lujania | Peronia (rojo) | `lujania` | `qc6r12` tile 9 |
| `luxury` | **trámites** | Cheto Hills | Chetoslovaquia (azul) | `chetohills` | `qc14r11` tile 4 |
| `ruined` | **cerrado** | Villa Esperanza | Franja Degrassa (amarillo) | `esperanza` | `qc5r27` tile 8 |

Aliases recomendados al portar: `municipio`↔`middle`, `tramites`↔`luxury`, `cerrado`↔`ruined`.

**Nota sketch v5:** los textos de cartel en el HTML están **cruzados** (luxury dice MUNICIPIO, middle dice TRÁMITES). Al portar, alinear carteles al contrato de arriba.

## Puerta (hoy)

- `doorAnchor` del factory → portal / door del nivel.  
- Destino temporal: **`tutorial`** (`doors` / teleporte estilo niveles).  
- Interior OFICINA u otro: después; no bloquea el exterior.

## Qué NO se porta del sketch

Pasto, sol sprite, camino adoquines, CRT HUD, showroom de 3 edificios juntos.

## Footprint (v5, aprox.)

- Cuerpo: **W16 × D10 × H7** (+ podium / escalinata ~2.5 m al frente).  
- Lujo con alas: ancho útil ~**25 m**.  
- Plaza/escalera al frente del `doorAnchor`.  
- Clearance recomendado: **radio libre ≥ 14 m** alrededor del centro del Group; zona faccional típica r≈7–9 **no** debe solapar el footprint.

---

## Audit de posicionamiento (código actual — 2026-12-16)

### Modo cuadrante / capital (`buildQuadrantLevel`, size 160)

| Prop | Posición típica | Radio / tamaño | Choque con gov? |
|------|-----------------|----------------|-----------------|
| Player spawn | `(0, -77)`, mira +Z | — | Pasillo de entrada |
| Totem “Cuadrante …” | spawn + forward×8 ≈ `(0, -69)` | ~1–2 m | **Sí si el edificio va al spawn** |
| FactionAnchor + zona bipolar + spawn NPC | `(0, 46)`, r zona ≈ **9**, spawn r≈7 | ancla = skin totem | **Sí si gov en (0,46)** |
| Recursos procedurales | esparcidos | nodos | Evitar centro del footprint |

**Conclusión cuadrante:** no colocar `gov_building` en el eje `(0, z)` entre spawn y ancla.  
**Ancla sugerida (por capital, mismo layout local):**

- Centro Group: **`(±20, -35)`** o **`(±22, -30)`** (al costado del paseo spawn→ancla).  
- `rotY` tal que la fachada / `doorAnchor` mire hacia el camino del jugador (hacia −X o +X según lado).  
- Mismo offset relativo en las 3 capitales (solo cambia `variant`).

### Modo campaña (`buildWorldLevel` + `buildGrietaFactionTerritories`)

| Prop | Posición | Nota |
|------|----------|------|
| Totem grieta | spawn + forward×8 | Cerca del jugador |
| Anclas 3 bandas | red `(-edge, 0.18·edge)`, blue `(+edge, …)`, yellow `(0, edge)` | Lejos del spawn; edge≈55 en size 160 |

Las capitales **reales** se juegan en **cuadrante/defend**, no en el trio de campaña. El gov va al flujo **place/quadrant capital**, no a los tres spots de campaña a la vez.

### Puerta → tutorial

Patrón existente: `doors: { … to: 'tutorial' }` / portal level.  
El `doorAnchor` del gov alimenta un portal invisible o `struct:door` delante de la escalinata; destino **`tutorial`** hasta haber interior.

### Checklist al implementar

- [ ] 1 gov por capital (variant según tabla).  
- [ ] Distancia centro gov ↔ FactionAnchor ≥ **20 m**.  
- [ ] Distancia centro gov ↔ totem de spawn ≥ **16 m**.  
- [ ] Footprint no tapa el path spawn→ancla.  
- [ ] E en puerta → tutorial (temp).  
- [ ] Carteles: municipio / trámites / cerrado según contrato (no textos cruzados del v5).  
- [ ] Acento facción = bandera/cartel (`faction-*-world`), no repintar muros enteros.
