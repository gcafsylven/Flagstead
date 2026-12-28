// All 24 Realistic Multi-Wing Settlers II Roman & Medieval Architectural Compounds
// Uses src/isoMaterials.js at ~2.75x monumental scale (780x720 2x supersampled sprites)
// with authentic weathered historical materials (aged terracotta clay, Welsh/Alpine charcoal slate,
// split cedar shakes, shaggy reed thatch, sloped battered stone plinths, dark-oak timber hoardings,
// multi-faceted craggy mountain rock outcrops for mines, conical thatched hayricks, and daylight leaded glass).

import { BUILDING_DEFS, FACTION, FACTION_INFO, SITE_TYPE } from '../constants.js';
import { drawPngBuilding, drawPngBuildingThumb, onBuildingSpritesUpdated } from '../buildingSprites.js';
import {
  drawArchedArcade,
  drawBatteredStonePlinth,
  drawChimneyStack,
  drawClimbingIvy,
  drawCompoundTerrace,
  drawConicalHayrick,
  drawDetailedConeRoof,
  drawDetailedGableRoof,
  drawDomedRotunda,
  drawGrainSack,
  drawHangingGuildSign,
  drawMonumentalBox,
  drawMonumentalTower,
  drawOakBarrel,
  drawPanedWindow,
  drawPorchAwning,
  drawPyramidalRoof,
  drawRealisticRockMassif,
  drawRomanArchDoor,
  drawRoofDormer,
  drawSplitRailFence,
  drawStoneButtress,
  drawTerracottaAmphora,
  drawTimberHoarding,
  drawWoodenCrate,
  iso,
  poly,
  seg,
  shadePainterly,
} from './isoMaterials.js';

function drawStaticBuilding(ctx, type, fInfo, depleted) {
  switch (type) {
    // ==================== HEADQUARTERS (Majestic Imperial Roman Capitolium Palace & Acropolis Citadel) ====================
    case 'headquarters': {
      // 1. Expansive Sunlit Marble-Paved Acropolis Plaza + Inlaid Courtyard Mosaic
      drawCompoundTerrace(ctx, 64, 32, 'stone');
      poly(
        ctx,
        [iso(12.8, 0.5, 0.15), iso(19.5, 0.5, 0.15), iso(19.5, 9.5, 0.15), iso(12.8, 9.5, 0.15)],
        '#dfd5bf',
        '#9c8e73',
        1.0
      );
      const mosC = iso(16.1, 5.0, 0.2);
      ctx.strokeStyle = fInfo.color;
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.ellipse(mosC.x, mosC.y, 7.8, 3.8, 0, 0, Math.PI * 2); ctx.stroke();

      // 2. Two-Tier Stepped Travertine Acropolis Podium & Battered Citadel Foundation
      drawBatteredStonePlinth(ctx, -16.8, -15.2, 0, 31.8, 28.8, 3.4, 1.5, '#d4cbb8', 100);
      poly(
        ctx,
        [iso(-16.8, -15.2, 3.4), iso(15.0, -15.2, 3.4), iso(15.0, 13.6, 3.4), iso(-16.8, 13.6, 3.4)],
        '#cfc5b1',
        '#918775',
        0.9
      );
      // Upper inner marble terrace step
      drawBatteredStonePlinth(ctx, -15.4, -14.0, 3.4, 28.4, 25.4, 1.8, 0.7, '#e6decb', 101);
      poly(
        ctx,
        [iso(-15.4, -14.0, 5.2), iso(13.0, -14.0, 5.2), iso(13.0, 11.4, 5.2), iso(-15.4, 11.4, 5.2)],
        '#ded5c2'
      );

      // 3. Rear Grand Imperial Basilica Great Hall (Ivory Marble + Terracotta Roof + Gilded Ridge + Dual Dormers)
      drawMonumentalBox(ctx, -14.6, -13.2, 5.2, 23.0, 14.8, 15.0, {
        leftCol: '#f2ead8', rightCol: '#cac0a8', style: 'marble', plinth: false, quoins: true, seed: 102,
      });
      // Classical marble cornice frieze band wrapping the basilica
      seg(ctx, iso(-14.8, 1.7, 19.6), iso(8.6, 1.7, 19.6), '#e6c265', 2.4);
      seg(ctx, iso(8.6, 1.7, 19.6), iso(8.6, -13.4, 19.6), '#b89235', 2.2);
      drawDetailedGableRoof(ctx, -14.6, -13.2, 20.2, 23.0, 14.8, 10.2, {
        ridgeAxis: 'x', sunCol: '#c44f31', shadeCol: '#8a321b', gableCol: '#f5eedc', gableStyle: 'stone', texture: 'tiles', overhang: 2.0, seed: 103,
      });
      // Gilded roof ridge cresting
      seg(ctx, iso(-14.2, -5.8, 30.5), iso(8.0, -5.8, 30.5), '#f2cf68', 2.2);
      drawRoofDormer(ctx, 'SW', -11.4, -1.6, 22.4, 4.2, 3.0, 3.6, {
        wallCol: '#f7f0df', roofCol: '#c95435', shutterCol: fInfo.dark,
      });
      drawRoofDormer(ctx, 'SW', 1.2, -1.6, 22.4, 4.2, 3.0, 3.6, {
        wallCol: '#f7f0df', roofCol: '#c95435', shutterCol: fInfo.dark,
      });

      // 4. Twin Refined Corner Limestone Palace Belfry Towers (NW & NE) with Gilded Finials & Lanterns
      for (const [tx, ty] of [[-15.2, -12.6], [9.6, -13.0]]) {
        drawMonumentalTower(ctx, tx, ty, 3.4, 3.9, 17.5, { col: '#e3dac6', machicolations: true });
        // Timber & stone belfry gallery
        drawMonumentalTower(ctx, tx, ty, 20.8, 4.2, 4.5, { col: '#f2ead6', stone: false });
        // Arched belfry dark lantern window
        const bw = iso(tx + 2.4, ty + 2.6, 22.4);
        ctx.fillStyle = '#29221a'; ctx.strokeStyle = '#d9b555'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.arc(bw.x, bw.y, 2.3, Math.PI, 0); ctx.lineTo(bw.x + 2.3, bw.y + 3.8); ctx.lineTo(bw.x - 2.3, bw.y + 3.8); ctx.closePath(); ctx.fill(); ctx.stroke();
        drawDetailedConeRoof(ctx, tx, ty, 25.2, 4.6, 10.6, '#394a5c');
        // Gleaming gold finial spire
        const sp = iso(tx, ty, 35.8);
        seg(ctx, sp, { x: sp.x, y: sp.y - 7 }, '#f2cf66', 1.8);
        ctx.fillStyle = '#ffe57a';
        ctx.beginPath(); ctx.arc(sp.x, sp.y - 7.5, 2.1, 0, Math.PI * 2); ctx.fill();
      }

      // 5. Soaring Central Imperial Pantheon Dome + Colonnaded Drum + Marble Lantern Cupola!
      drawDomedRotunda(ctx, -3.2, -5.8, 24.4, 6.0, 5.4, 8.8, {
        drumCol: '#f7f1e1', domeCol: '#386b5e', ribCol: '#f0c756',
      });
      // Carved marble cupola lantern perched at dome apex
      drawMonumentalTower(ctx, -3.2, -5.8, 38.2, 1.9, 3.2, { col: '#faf5e8', stone: false });
      drawDetailedConeRoof(ctx, -3.2, -5.8, 41.3, 2.2, 3.8, '#e3b844');

      // 6. Sunlit West Marble Cloister Colonnade Wing (4-Arch Portico + Flowerbox Windows + Ivy)
      drawMonumentalBox(ctx, -15.0, 1.6, 5.2, 14.8, 9.8, 10.4, {
        leftCol: '#f7f0e0', rightCol: '#d1c6ae', style: 'marble', plinth: false, quoins: true, seed: 104,
      });
      drawArchedArcade(ctx, 'SW', -14.2, 11.4, 5.2, 13.4, 8.6, 4, '#faf4e6');
      drawDetailedGableRoof(ctx, -15.0, 1.6, 15.6, 14.8, 9.8, 6.8, {
        ridgeAxis: 'y', sunCol: '#c75436', shadeCol: '#8f361e', gableCol: '#f7f0e0', texture: 'tiles', seed: 105,
      });
      drawPanedWindow(ctx, 'SW', -15.0, 11.4, 10.8, 3.2, 3.4, 3.2, { flowerbox: true, shutterCol: fInfo.dark });
      drawPanedWindow(ctx, 'SW', -15.0, 11.4, 10.8, 8.8, 3.4, 3.2, { flowerbox: true, shutterCol: fInfo.dark });
      drawClimbingIvy(ctx, 'SW', -14.2, 11.4, 5.2, 8.8, 11);

      // 7. SW Corner Palace Watchtower anchoring the Cloister Wing
      drawMonumentalTower(ctx, -15.4, 10.8, 3.4, 3.3, 14.8, { col: '#e6dec9', machicolations: true });
      drawDetailedConeRoof(ctx, -15.4, 10.8, 18.2, 3.7, 8.2, '#3d4f63');

      // 8. Grand Triumphal Roman Gatehouse Bastion facing SE Entrance Flag
      drawMonumentalBox(ctx, -0.2, -1.6, 5.2, 13.4, 13.0, 12.6, {
        leftCol: '#ede4cf', rightCol: '#c2b69c', topCol: '#857d6e', style: 'marble', plinth: false, quoins: true, drawTop: true, seed: 106,
      });
      drawStoneButtress(ctx, 'SW', 0.4, 11.4, 5.2, 2.2, 1.4, 10.8, '#dfd5bf');
      drawPanedWindow(ctx, 'SW', -0.2, 11.4, 9.6, 4.8, 4.0, 3.6, { flowerbox: true, shutterCol: fInfo.dark });

      // Gatehouse rampart promenade & sculpted marble crenellations
      poly(
        ctx,
        [iso(1.0, -0.4, 17.85), iso(11.8, -0.4, 17.85), iso(11.8, 10.2, 17.85), iso(1.0, 10.2, 17.85)],
        '#696256',
        'rgba(28,22,16,0.45)',
        0.85
      );
      for (let k = 0; k < 4; k++) {
        drawMonumentalBox(ctx, 0.2 + k * 3.2, 10.1, 17.8, 2.0, 1.3, 2.2, {
          leftCol: '#f2ead6', rightCol: '#c4b89f', topCol: '#e6dcc5', style: 'stone', drawTop: true, eaveShadow: false, quoins: false,
        });
        drawMonumentalBox(ctx, 11.9, -1.0 + k * 3.2, 17.8, 1.3, 2.0, 2.2, {
          leftCol: '#e8dfc9', rightCol: '#b8ac93', topCol: '#dbd1ba', style: 'stone', drawTop: true, eaveShadow: false, quoins: false,
        });
      }

      // Classical Fluted Columns framing the Triumphal Double Gate + Portcullis + Gilded Aquila Medallion
      drawRomanArchDoor(ctx, 'SE', 13.2, -1.6, 5.2, 3.1, 6.8, 8.2, { arched: true, doorCol: '#4a260e', stoneTrim: '#faf4e6' });
      drawMonumentalTower(ctx, 13.4, 1.0, 5.2, 0.95, 10.8, { col: '#faf4e6', stone: false });
      drawMonumentalTower(ctx, 13.4, 8.8, 5.2, 0.95, 10.8, { col: '#faf4e6', stone: false });
      for (let py = 2.4; py <= 7.6; py += 1.3) {
        seg(ctx, iso(13.3, py, 11.6), iso(13.3, py, 9.6), '#23282e', 1.5);
      }
      // Gilded Imperial Roman Laurel & Aquila Crest over the Gate Arch
      const crest = iso(13.4, 4.9, 15.6);
      ctx.fillStyle = '#e8ba42'; ctx.strokeStyle = '#634306'; ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.ellipse(crest.x, crest.y, 3.2, 3.6, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = fInfo.color;
      ctx.beginPath(); ctx.ellipse(crest.x, crest.y, 1.8, 2.2, 0.2, 0, Math.PI * 2); ctx.fill();

      // Twin Hanging Vertical Imperial Tapestries flanking the Palace Entrance!
      for (const ty of [-0.4, 10.2]) {
        poly(
          ctx,
          [iso(13.4, ty - 0.6, 15.8), iso(13.4, ty + 0.6, 15.8), iso(13.4, ty + 0.6, 9.2), iso(13.4, ty, 7.8), iso(13.4, ty - 0.6, 9.2)],
          fInfo.color,
          '#e6bd4e',
          1.0
        );
      }

      // 9. Ceremonial Stepped Marble Palace Staircase descending from Triumphal Gate to SE Plaza!
      for (let st = 0; st < 4; st++) {
        const z = st * 1.3;
        const sx = 13.0 + (3 - st) * 1.1;
        drawMonumentalBox(ctx, sx, 1.6, z, 1.4, 6.8, 1.35, {
          leftCol: '#f2ead8', rightCol: '#c7bda6', topCol: '#faf4e6', style: 'marble', drawTop: true, eaveShadow: false, quoins: false,
        });
      }

      // 10. Twin Bronze Palace Brazier Pedestals flanking the Staircase (flames animated live!)
      for (const by of [0.4, 9.4]) {
        drawMonumentalTower(ctx, 16.4, by, 0, 1.3, 4.0, { col: '#d9d0bd', stone: true });
        const bp = iso(16.4, by, 4.2);
        ctx.fillStyle = '#3b332b'; ctx.strokeStyle = '#c99b38'; ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, 3.8, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      // Curated Imperial Supply Props on the lower Marble Plaza
      drawWoodenCrate(ctx, 2.6, 14.0, 0, 2.8);
      drawOakBarrel(ctx, 6.8, 14.6, 0);
      drawTerracottaAmphora(ctx, 9.8, 14.2, 0);
      drawGrainSack(ctx, -2.2, 14.6, 0);
      break;
    }

    // ==================== FORTRESS (Monumental 4-Towered Limestone & Slate Castle Citadel) ====================
    case 'fortress': {
      drawCompoundTerrace(ctx, 56, 28, 'stone');

      // Sloped Battered Castle Curtain Foundation + Weathered Limestone Walls
      drawBatteredStonePlinth(ctx, -13.2, -13.2, 0, 25.4, 25.4, 3.8, 1.6, '#aba59a', 109);
      drawMonumentalBox(ctx, -13.2, -13.2, 3.8, 25.4, 25.4, 9.6, {
        leftCol: '#ccc6ba', rightCol: '#999388', topCol: '#6e6a62', style: 'stone', plinth: false, drawTop: true, seed: 110,
      });
      drawStoneButtress(ctx, 'SW', -7.2, 12.2, 3.8, 2.4, 1.5, 8.8, '#bfb9ad');
      drawStoneButtress(ctx, 'SW', 2.4, 12.2, 3.8, 2.4, 1.5, 8.8, '#bfb9ad');

      for (let i = 0; i < 5; i++) {
        drawMonumentalBox(ctx, -11.2 + i * 4.9, 10.9, 13.4, 2.5, 1.3, 2.1, {
          leftCol: '#d6d0c4', rightCol: '#9e988d', topCol: '#c4beb2', style: 'stone', drawTop: true, eaveShadow: false, quoins: false,
        });
      }

      // 4 Heavy Round Corner Towers with Corbeled Machicolations & Dark-Slate Conical Spires!
      for (const [tx, ty] of [[-13.2, -12.8], [11.8, -12.8], [-13.2, 11.8], [11.8, 11.8]]) {
        drawMonumentalTower(ctx, tx, ty, 0, 3.7, 17.8, { col: '#c7c1b5', machicolations: true });
        drawDetailedConeRoof(ctx, tx, ty, 17.8, 4.0, 8.4, '#3d4856');
      }

      // Twin Barbican Gatehouse Turrets + Iron-Portcullis Archway
      drawMonumentalTower(ctx, 12.4, -4.6, 0, 2.7, 15.4, { col: '#cfc9bd', machicolations: true });
      drawDetailedConeRoof(ctx, 12.4, -4.6, 15.4, 3.0, 6.4, '#8f3822');
      drawMonumentalTower(ctx, 12.4, 4.2, 0, 2.7, 15.4, { col: '#cfc9bd', machicolations: true });
      drawDetailedConeRoof(ctx, 12.4, 4.2, 15.4, 3.0, 6.4, '#8f3822');

      drawRomanArchDoor(ctx, 'SE', 12.2, -13.2, 0, 10.0, 5.8, 8.4, { arched: true, doorCol: '#36200f', stoneTrim: '#dfd9cd' });
      for (let py = -2.2; py <= 1.8; py += 1.0) {
        seg(ctx, iso(12.3, py, 7.4), iso(12.3, py, 5.6), '#22272c', 1.4);
      }

      // Soaring Central Stone Keep + Timber Hoarding + Terracotta Hip/Gable Roof!
      drawMonumentalBox(ctx, -6.8, -7.2, 13.4, 12.6, 12.6, 10.2, {
        leftCol: '#d9d3c7', rightCol: '#a39d92', style: 'stone', quoins: true, seed: 112,
      });
      drawTimberHoarding(ctx, -6.8, -7.2, 22.8, 12.6, 12.6, 3.2, 1.0, 114);
      drawDetailedGableRoof(ctx, -7.8, -8.2, 26.0, 14.6, 14.6, 8.2, {
        ridgeAxis: 'x', sunCol: '#ab4329', shadeCol: '#782b18', gableCol: '#8c5d34', gableStyle: 'plain', texture: 'tiles', seed: 113,
      });

      // Painted Heraldic Faction Shields along SW Curtain Wall
      for (const sx of [-9.2, -3.4, 6.4]) {
        poly(
          ctx,
          [iso(sx - 1.2, 12.35, 10.2), iso(sx + 1.2, 12.35, 10.2), iso(sx + 1.2, 12.35, 6.2), iso(sx - 1.2, 12.35, 6.2)],
          fInfo.color,
          '#d9b13b',
          1.0
        );
        const sp = iso(sx, 12.4, 8.2);
        ctx.fillStyle = '#e6c14c';
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 1.15, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }

    // ==================== WATCHTOWER (Realistic Roman Stone Beacon Keep + Battered Bastion + Hoarding Gallery) ====================
    case 'watchtower': {
      drawCompoundTerrace(ctx, 41, 20.5, 'stone');

      // Sloped Battered Stone Bastion Base + Crenellated Parapet
      drawBatteredStonePlinth(ctx, -8.0, -8.0, 0, 14.8, 14.8, 3.6, 1.5, '#b0aaa0', 119);
      drawMonumentalBox(ctx, -8.0, -8.0, 3.6, 14.8, 14.8, 5.6, {
        leftCol: '#c9c3b8', rightCol: '#969187', topCol: '#736f67', style: 'stone', drawTop: true, seed: 120,
      });

      // Lower Terracotta-Roofed Stone Guardhouse Entry Porch on SE/SW
      drawMonumentalBox(ctx, -10.8, -1.5, 0, 5.5, 8.8, 7.6, {
        leftCol: '#d4cec2', rightCol: '#a19b90', style: 'stone', plinth: true, seed: 121,
      });
      drawDetailedGableRoof(ctx, -10.8, -1.5, 7.6, 5.5, 8.8, 5.0, {
        ridgeAxis: 'y', sunCol: '#ad482d', shadeCol: '#7a2f1b', gableCol: '#d4cec2', gableStyle: 'stone', texture: 'tiles', seed: 122,
      });
      drawRomanArchDoor(ctx, 'SE', 6.8, -8.0, 0, 4.5, 5.0, 6.8, { arched: true, doorCol: '#422610', stoneTrim: '#dfd9ce' });

      // Soaring Weathered Sandstone Cylindrical Beacon Shaft + Arrow Slits + Ivy!
      drawMonumentalTower(ctx, -0.6, -0.6, 9.0, 4.9, 18.5, { col: '#cfc9bd', machicolations: true });
      drawClimbingIvy(ctx, 'SW', -3.2, 4.0, 9.2, 10.5, 19);
      for (const [ax, ay, az] of [[-2.0, 4.4, 15.0], [-2.0, 4.4, 21.8], [4.0, 0.8, 18.4]]) {
        const ap = iso(ax, ay, az);
        ctx.fillStyle = '#171a1f'; ctx.strokeStyle = '#aba59a'; ctx.lineWidth = 0.85;
        ctx.fillRect(ap.x - 1.4, ap.y - 4.6, 2.8, 8.4);
        ctx.strokeRect(ap.x - 1.4, ap.y - 4.6, 2.8, 8.4);
      }

      // Dark-Oak Corbeled Timber Hoarding Lookout Gallery + Charcoal-Slate Spire!
      for (let k = 0; k < 7; k++) {
        const a = (k / 6) * Math.PI;
        const p0 = iso(-0.6 - Math.cos(a) * 4.7, -0.6 + Math.sin(a) * 4.7, 25.8);
        const p1 = iso(-0.6 - Math.cos(a) * 5.8, -0.6 + Math.sin(a) * 5.8, 27.5);
        seg(ctx, p0, p1, '#422711', 2.1);
      }
      drawMonumentalTower(ctx, -0.6, -0.6, 27.3, 5.8, 4.4, { col: '#82552e', stone: false });
      drawDetailedConeRoof(ctx, -0.6, -0.6, 31.7, 6.2, 10.6, '#3b4654');
      drawOakBarrel(ctx, -2.8, 9.2, 0);
      break;
    }

    // ==================== GUARDHOUSE (Fortified Medieval Stone Watch-Keep + Oak Hoarding + Terracotta Gate Wing) ====================
    case 'guardhouse': {
      drawCompoundTerrace(ctx, 43, 21.5, 'stone');

      // 1. Sloped Battered Limestone Foundation anchoring the Main Square Stone Keep!
      drawBatteredStonePlinth(ctx, -10.2, -9.5, 0, 13.6, 14.0, 3.4, 1.4, '#b3aca0', 128);
      drawMonumentalBox(ctx, -10.2, -9.5, 3.4, 13.6, 14.0, 11.4, {
        leftCol: '#d1cabe', rightCol: '#9e978c', style: 'stone', plinth: false, quoins: true, seed: 130,
      });
      drawStoneButtress(ctx, 'SW', -9.4, 4.5, 3.4, 2.2, 1.4, 9.5, '#c2bbb0');
      drawClimbingIvy(ctx, 'SW', -2.2, 4.5, 1.0, 10.5, 37);

      // Recessed Stone Arrow-Slit & Iron-Barred Guard Window on SW Stone Keep
      drawPanedWindow(ctx, 'SW', -10.2, 4.5, 8.2, 4.6, 3.2, 3.6, { shutters: true, shutterCol: fInfo.dark });
      drawChimneyStack(ctx, -9.2, -7.8, 16.0, 8.8, '#8f7d6e');

      // 2. Overhanging Dark-Oak Medieval Timber Hoarding Gallery + Steep Dark-Slate Pyramidal Tower Roof!
      drawTimberHoarding(ctx, -10.2, -9.5, 14.8, 13.6, 14.0, 3.8, 1.25, 131);
      drawPyramidalRoof(ctx, -11.4, -10.7, 18.6, 16.0, 16.4, 9.6, {
        sunCol: '#455161',
        shadeCol: '#2d3642',
        texture: 'slate',
        overhang: 1.3,
        seed: 132,
      });

      // 3. Lower Attached Terracotta-Tiled Stone Gatehouse Wing facing SE Entrance Flag!
      drawBatteredStonePlinth(ctx, 3.4, -7.5, 0, 7.6, 11.4, 2.4, 1.0, '#aba498', 133);
      drawMonumentalBox(ctx, 3.4, -7.5, 2.4, 7.6, 11.4, 7.4, {
        leftCol: '#ccc5b8', rightCol: '#999287', style: 'stone', quoins: true, seed: 134,
      });
      drawDetailedGableRoof(ctx, 2.8, -7.5, 9.8, 8.2, 11.4, 6.2, {
        ridgeAxis: 'x', sunCol: '#b34b30', shadeCol: '#7d311c', gableCol: '#ccc5b8', gableStyle: 'stone', texture: 'tiles', overhang: 1.4, seed: 135,
      });
      drawRomanArchDoor(ctx, 'SE', 11.0, -7.5, 0, 3.2, 5.0, 7.2, { arched: true, doorCol: '#42250e', stoneTrim: '#e0d9cc' });

      // Isometric Heraldic Faction Shield & Spear Rack beside Gatehouse Arch
      poly(
        ctx,
        [iso(7.2, 4.05, 7.4), iso(9.6, 4.05, 7.4), iso(9.6, 4.05, 3.4), iso(7.2, 4.05, 3.4)],
        fInfo.color,
        '#d9b13b',
        1.05
      );
      const sh = iso(8.4, 4.1, 5.4);
      ctx.fillStyle = '#ebd06b';
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 1.15, 0, Math.PI * 2); ctx.fill();
      drawOakBarrel(ctx, 4.8, 6.2, 0);
      break;
    }

    // ==================== BARRACKS (Frontier Fieldstone & Timber Guardhouse + Log Stockade Court) ====================
    case 'barracks': {
      drawCompoundTerrace(ctx, 40, 20, 'cobble');

      // Realistic Sharpened-Oak Log Stockade Wall with Horizontal Binding Rails enclosing SW Yard!
      for (let py = -6.0; py <= 8.8; py += 1.45) {
        const h = 5.8 + ((Math.abs(Math.round(py * 2)) % 3) * 0.35);
        seg(ctx, iso(-11.8, py, 0), iso(-11.8, py, h), '#784d27', 3.4);
      }
      seg(ctx, iso(-11.7, -6.0, 2.2), iso(-11.7, 8.8, 2.2), '#4f3015', 1.8);
      seg(ctx, iso(-11.7, -6.0, 4.4), iso(-11.7, 8.8, 4.4), '#4f3015', 1.8);
      for (let px = -11.8; px <= -5.2; px += 1.45) {
        const h = 5.6 + ((Math.abs(Math.round(px * 2)) % 3) * 0.35);
        seg(ctx, iso(px, 8.8, 0), iso(px, 8.8, h), '#8c5b2f', 3.4);
      }
      seg(ctx, iso(-11.8, 8.9, 2.2), iso(-5.2, 8.9, 2.2), '#593618', 1.8);
      seg(ctx, iso(-11.8, 8.9, 4.4), iso(-5.2, 8.9, 4.4), '#593618', 1.8);

      // Fieldstone-Base & Oak-Fachwerk Frontier Garrison Lodge with Aged Terracotta Roof!
      drawBatteredStonePlinth(ctx, -6.2, -8.2, 0, 15.0, 14.8, 2.6, 0.9, '#a69f93', 139);
      drawMonumentalBox(ctx, -6.2, -8.2, 2.6, 15.0, 14.8, 8.2, {
        leftCol: '#ebe0c7', rightCol: '#c2b59b', style: 'fachwerk', plinth: false, seed: 140,
      });
      drawChimneyStack(ctx, -4.5, -6.2, 13.5, 6.8, '#8a796b');
      drawDetailedGableRoof(ctx, -6.2, -8.2, 10.8, 15.0, 14.8, 8.2, {
        ridgeAxis: 'x', sunCol: '#b04b30', shadeCol: '#7a301c', gableCol: '#ebe0c7', texture: 'tiles', overhang: 1.6, seed: 141,
      });
      drawRoofDormer(ctx, 'SW', -0.8, 3.4, 12.6, 3.8, 2.8, 3.2, {
        wallCol: '#efe4cc', roofCol: '#b85035', shutterCol: fInfo.dark,
      });

      // Timber Watch-Awning over Arched Entrance + Training Dummy & Weapon Rack!
      drawPorchAwning(ctx, 'SE', 8.8, -5.2, 0, 9.2, 3.0, 6.8, 2.0, { col1: '#7d4d25', posts: 3 });
      drawRomanArchDoor(ctx, 'SE', 8.8, -8.2, 0, 5.0, 4.8, 6.6, { arched: true, doorCol: '#472810' });
      drawPanedWindow(ctx, 'SW', -6.2, 6.6, 5.2, 5.0, 3.6, 3.0, { shutterCol: fInfo.dark });

      seg(ctx, iso(-8.6, 3.8, 0), iso(-8.6, 3.8, 6.5), '#5e3919', 2.8);
      seg(ctx, iso(-10.2, 3.8, 4.6), iso(-7.0, 3.8, 4.6), '#7d4e25', 2.3);
      drawMonumentalTower(ctx, -8.6, 3.8, 3.0, 1.15, 2.5, { col: '#cfb07c', stone: false });
      break;
    }

    // ==================== WOODCUTTER (Alpine L-Wing Log Lodge + Veranda Porch + Sawbuck & Log Crib) ====================
    case 'woodcutter': {
      drawCompoundTerrace(ctx, 41, 20.5, 'cobble');

      drawMonumentalBox(ctx, -11.0, -8.8, 0, 15.5, 13.5, 10.2, {
        leftCol: '#ab723e', rightCol: '#805229', style: 'logs', plinth: true, quoins: false, seed: 150,
      });
      drawChimneyStack(ctx, -8.5, -6.5, 13.5, 7.8, '#857c70');
      drawDetailedGableRoof(ctx, -11.0, -8.8, 10.2, 15.5, 13.5, 8.8, {
        ridgeAxis: 'x', sunCol: '#7d4d28', shadeCol: '#573318', gableCol: '#9e6837', gableStyle: 'plain', texture: 'shingles', overhang: 1.8, seed: 151,
      });
      drawRoofDormer(ctx, 'SW', -5.5, 1.4, 12.0, 3.8, 2.8, 3.2, {
        wallCol: '#b57b45', roofCol: '#87542d', shutterCol: '#386334',
      });

      drawPorchAwning(ctx, 'SW', -10.2, 4.7, 0, 11.5, 3.6, 6.2, 2.2, { col1: '#6e421e', posts: 3 });
      drawRomanArchDoor(ctx, 'SE', 4.5, -8.8, 0, 4.2, 4.6, 6.4, { arched: false, doorCol: '#42250e' });
      drawPanedWindow(ctx, 'SW', -11.0, 4.7, 3.6, 4.6, 3.8, 3.0, { flowerbox: true, shutterCol: '#3b6b35' });

      drawPorchAwning(ctx, 'SE', 4.5, -3.5, 0, 8.2, 4.8, 5.8, 1.8, { col1: '#824f26', posts: 2 });
      for (const [lx, ly, lz] of [[5.4, -2.6, 0], [7.3, -2.6, 0], [6.3, -2.6, 1.9], [5.4, 1.2, 0], [7.3, 1.2, 0]]) {
        drawMonumentalBox(ctx, lx, ly, lz, 1.8, 3.4, 1.8, {
          leftCol: '#e0b87d', rightCol: '#70431d', topCol: '#8c5628', style: 'plaster', drawTop: true, eaveShadow: false, quoins: false,
        });
      }

      seg(ctx, iso(-6.5, 10.0, 0), iso(-6.5, 11.8, 3.6), '#5c3717', 2.0);
      seg(ctx, iso(-6.5, 11.8, 0), iso(-6.5, 10.0, 3.6), '#5c3717', 2.0);
      seg(ctx, iso(-2.5, 10.0, 0), iso(-2.5, 11.8, 3.6), '#5c3717', 2.0);
      seg(ctx, iso(-2.5, 11.8, 0), iso(-2.5, 10.0, 3.6), '#5c3717', 2.0);
      seg(ctx, iso(-7.8, 10.9, 2.8), iso(-1.2, 10.9, 2.8), '#8f5b2c', 4.2);

      drawMonumentalTower(ctx, 2.5, 9.6, 0, 1.8, 2.8, { col: '#784a22', stone: false });
      const st = iso(2.5, 9.6, 2.8);
      ctx.fillStyle = '#e3cc96'; ctx.strokeStyle = '#4a2c13'; ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.ellipse(st.x, st.y, 4.2, 2.1, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      seg(ctx, st, { x: st.x - 6.2, y: st.y - 8.2 }, '#9e6633', 2.2);
      poly(ctx, [{ x: st.x - 1, y: st.y - 1 }, { x: st.x - 4.8, y: st.y - 4.0 }, { x: st.x - 2.4, y: st.y + 1.0 }], '#d4dfe8', '#3d4650', 0.9);
      break;
    }

    // ==================== FORESTER (Woodland Storybook Cottage + Ivy + Fenced Sapling Nursery) ====================
    case 'forester': {
      drawCompoundTerrace(ctx, 41, 20.5, 'cobble');

      drawMonumentalBox(ctx, -11.0, -8.8, 0, 14.5, 13.0, 10.0, {
        leftCol: '#ede3ca', rightCol: '#c4b89e', style: 'fachwerk', plinth: true, seed: 160,
      });
      drawDetailedGableRoof(ctx, -11.0, -8.8, 10.0, 14.5, 13.0, 8.8, {
        ridgeAxis: 'y', sunCol: '#4d7344', shadeCol: '#334f2c', gableCol: '#ede3ca', texture: 'shingles', overhang: 1.8, seed: 161,
      });
      drawRoofDormer(ctx, 'SE', 0.5, -4.2, 11.8, 3.8, 2.8, 3.2, {
        wallCol: '#ede3ca', roofCol: '#547d4a', shutterCol: '#7d4f25',
      });
      drawClimbingIvy(ctx, 'SW', -9.8, 4.2, 0.5, 8.8, 23);
      drawClimbingIvy(ctx, 'SW', -1.2, 4.2, 0.5, 8.2, 41);
      drawRomanArchDoor(ctx, 'SW', -11.0, 4.2, 0, 4.8, 4.6, 6.2, { arched: true, doorCol: '#523216' });
      drawPanedWindow(ctx, 'SW', -11.0, 4.2, 4.0, 10.2, 3.2, 2.8, { flowerbox: true });

      drawSplitRailFence(ctx, 3.8, -6.5, 12.2, -6.5, 0, 3);
      drawSplitRailFence(ctx, 12.2, -6.5, 12.2, 6.8, 0, 3);
      drawSplitRailFence(ctx, 3.8, 6.8, 12.2, 6.8, 0, 3);
      poly(ctx, [iso(4.2, -5.8, 0.1), iso(11.6, -5.8, 0.1), iso(11.6, 6.2, 0.1), iso(4.2, 6.2, 0.1)], 'rgba(84, 60, 34, 0.58)');

      for (const [sx, sy, h] of [[6.2, -3.2, 9.5], [9.8, -3.0, 11.0], [6.4, 2.2, 10.5], [9.8, 2.5, 8.8]]) {
        const sp = iso(sx, sy, 0.2);
        ctx.fillStyle = '#543316';
        ctx.fillRect(sp.x - 1.0, sp.y - 4.5, 2.0, 4.5);
        ctx.fillStyle = '#2d702b';
        ctx.beginPath(); ctx.moveTo(sp.x, sp.y - h - 4); ctx.lineTo(sp.x - 4.5, sp.y - 3.5); ctx.lineTo(sp.x + 4.5, sp.y - 3.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#479e3e';
        ctx.beginPath(); ctx.moveTo(sp.x, sp.y - h - 6); ctx.lineTo(sp.x - 3.6, sp.y - 7.0); ctx.lineTo(sp.x + 3.6, sp.y - 7.0); ctx.closePath(); ctx.fill();
      }
      drawOakBarrel(ctx, -6.5, 8.2, 0);
      break;
    }

    // ==================== QUARRY (Buttressed Mason's Guildhall + Carving Shelter + Counterweight Crane) ====================
    case 'quarry': {
      drawCompoundTerrace(ctx, 42, 21, 'stone');

      drawBatteredStonePlinth(ctx, -11.5, -9.0, 0, 15.0, 13.5, 2.6, 1.0, '#aba69e', 169);
      drawMonumentalBox(ctx, -11.5, -9.0, 2.6, 15.0, 13.5, 8.4, {
        leftCol: '#c7c4bc', rightCol: '#96938c', style: 'stone', plinth: false, quoins: true, seed: 170,
      });
      drawStoneButtress(ctx, 'SW', -10.6, 4.5, 2.6, 2.2, 1.4, 7.6, '#bab6ae');
      drawDetailedGableRoof(ctx, -11.5, -9.0, 11.0, 15.0, 13.5, 8.2, {
        ridgeAxis: 'x', sunCol: '#4e5966', shadeCol: '#343d47', gableCol: '#c7c4bc', gableStyle: 'stone', texture: 'slate', overhang: 1.7, seed: 171,
      });
      drawRoofDormer(ctx, 'SW', -6.0, 1.2, 12.8, 3.8, 2.8, 3.2, {
        wallCol: '#ccc9c1', roofCol: '#566270', shutterCol: '#6e4622',
      });
      drawRomanArchDoor(ctx, 'SE', 3.5, -9.0, 0, 4.2, 4.8, 6.8, { arched: true });

      drawPorchAwning(ctx, 'SW', -7.5, 4.5, 0, 10.5, 4.2, 6.2, 2.0, { col1: '#7d4f25', posts: 3 });
      drawMonumentalBox(ctx, -5.8, 6.0, 0, 5.2, 3.4, 3.0, {
        leftCol: '#d9d6ce', rightCol: '#a3a098', topCol: '#ebe8e1', style: 'stone', drawTop: true, eaveShadow: false,
      });
      drawMonumentalTower(ctx, 0.6, 7.2, 0, 1.35, 5.2, { col: '#e6e3dc', stone: false });

      // Slewing Timber Derrick Crane hoisting a Dressed Ashlar Block
      const mastB = iso(8.8, -3.2, 0);
      const mastT = iso(8.8, -3.2, 19.0);
      const jibTip = iso(12.8, 4.2, 16.8);
      drawMonumentalBox(ctx, 6.8, -5.2, 0, 4.0, 4.0, 2.6, {
        leftCol: '#825226', rightCol: '#5c3817', topCol: '#9e6632', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
      });
      seg(ctx, mastB, mastT, '#4d2d13', 3.8);
      seg(ctx, iso(5.8, -3.2, 2.4), iso(8.8, -3.2, 13.0), '#70451f', 2.5);
      seg(ctx, mastT, jibTip, '#6e431e', 3.0);
      seg(ctx, iso(8.8, -3.2, 13.5), iso(11.4, 1.5, 17.6), '#855327', 2.2);
      seg(ctx, jibTip, iso(12.8, 4.2, 7.2), '#dbd0b4', 1.5);
      drawMonumentalBox(ctx, 11.0, 2.4, 3.6, 3.8, 3.8, 3.5, {
        leftCol: '#dedbd3', rightCol: '#a6a39b', topCol: '#f0ede6', style: 'stone', drawTop: true, eaveShadow: false,
      });
      drawMonumentalBox(ctx, 4.8, 2.2, 0, 4.4, 3.8, 3.2, {
        leftCol: '#cfccc4', rightCol: '#99968f', topCol: '#e3e0d8', style: 'stone', drawTop: true, eaveShadow: false,
      });
      break;
    }

    // ==================== WELL (Roman Nymphaeum Fountain Shrine + Tiled Canopy Pavilion + Amphorae) ====================
    case 'well': {
      drawCompoundTerrace(ctx, 36, 18, 'stone');

      drawMonumentalBox(ctx, -7.5, -8.2, 0, 13.5, 3.2, 11.5, {
        leftCol: '#ded7ca', rightCol: '#b5ae9f', topCol: '#c9c2b3', style: 'stone', drawTop: true, seed: 179,
      });
      drawRomanArchDoor(ctx, 'SW', -7.5, -5.0, 3.5, 4.2, 5.0, 5.5, { arched: true, doorCol: '#1f5e8a', stoneTrim: '#efe9dc' });
      drawClimbingIvy(ctx, 'SW', -6.2, -5.0, 1.0, 9.5, 17);

      drawMonumentalTower(ctx, -0.8, 1.2, 0, 6.0, 4.8, { col: '#c9c3b6', stone: true });
      const wt = iso(-0.8, 1.2, 4.4);
      const wg = ctx.createRadialGradient(wt.x - 3, wt.y - 1, 2, wt.x, wt.y, 15);
      wg.addColorStop(0, '#78ccf2');
      wg.addColorStop(0.55, '#1f78c4');
      wg.addColorStop(1, '#0f4170');
      ctx.fillStyle = wg;
      ctx.beginPath(); ctx.ellipse(wt.x, wt.y, 14.5, 7.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(215, 244, 255, 0.72)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(wt.x, wt.y, 7.8, 3.5, 0, 0, Math.PI * 2); ctx.stroke();

      for (const [px, py] of [[-5.2, 5.2], [3.8, 5.2], [3.8, -2.8], [-5.2, -2.8]]) {
        seg(ctx, iso(px, py, 4.5), iso(px, py, 14.8), '#573417', 3.0);
      }
      seg(ctx, iso(-5.2, 1.2, 11.4), iso(3.8, 1.2, 11.4), '#7d4e24', 2.8);
      seg(ctx, iso(-0.8, 1.2, 11.4), iso(-0.8, 1.2, 6.6), '#dbd0b2', 1.5);
      drawMonumentalTower(ctx, -0.8, 1.2, 4.6, 1.6, 2.5, { col: '#945e2c', stone: false });

      drawDetailedGableRoof(ctx, -6.4, -3.8, 14.5, 11.4, 10.2, 7.2, {
        ridgeAxis: 'x', sunCol: '#b84c30', shadeCol: '#85311c', gableCol: '#e8dec8', texture: 'tiles', seed: 180,
      });
      drawTerracottaAmphora(ctx, 6.8, 3.8, 0);
      drawTerracottaAmphora(ctx, 8.6, 1.4, 0);
      drawOakBarrel(ctx, -7.8, 6.2, 0);
      break;
    }

    // ==================== FISHERY (Land-Based Fisherman's Cottage + Drying Nets + Beached Rowboat + Barrels) ====================
    case 'fishery': {
      drawCompoundTerrace(ctx, 41, 20.5, 'cobble');

      // Grounded stone-plinth half-timber fisherman's cottage on dry land
      drawMonumentalBox(ctx, -10.8, -8.2, 0, 14.4, 13.0, 10.6, {
        leftCol: '#ebe1cc', rightCol: '#bfb59e', style: 'fachwerk', plinth: true, seed: 190,
      });
      drawChimneyStack(ctx, -8.6, -6.2, 13.5, 6.8, '#8a7d6d');
      drawDetailedGableRoof(ctx, -10.8, -8.2, 10.6, 14.4, 13.0, 8.8, {
        ridgeAxis: 'x', sunCol: '#465869', shadeCol: '#2e3b47', gableCol: '#ebe1cc', texture: 'slate', overhang: 1.8, seed: 191,
      });
      drawRoofDormer(ctx, 'SW', -5.5, 1.8, 12.6, 3.8, 2.8, 3.2, {
        wallCol: '#ede4cf', roofCol: '#4f6375', shutterCol: '#2e5d7d',
      });
      drawPorchAwning(ctx, 'SW', -10.0, 4.8, 0, 9.6, 3.5, 5.8, 1.8, { col1: '#35658a', col2: '#efe9da', posts: 3 });
      drawHangingGuildSign(ctx, 'SE', 3.6, 2.2, 10.2, '#2e6f9e', '#bfe8fa');
      drawRomanArchDoor(ctx, 'SE', 3.6, -8.2, 0, 4.2, 4.6, 6.4, { arched: true });
      drawPanedWindow(ctx, 'SW', -10.8, 4.8, 5.2, 4.6, 3.6, 3.0, { flowerbox: true, shutterCol: '#2e6287' });

      // Timber drying-net frame standing in the cottage yard
      seg(ctx, iso(7.4, -5.2, 0), iso(7.4, -5.2, 10.6), '#5e3919', 2.6);
      seg(ctx, iso(7.4, 4.6, 0), iso(7.4, 4.6, 10.6), '#5e3919', 2.6);
      seg(ctx, iso(7.4, -5.2, 9.9), iso(7.4, 4.6, 9.9), '#7d4e24', 2.4);
      poly(
        ctx,
        [iso(7.4, -4.6, 9.6), iso(7.4, 4.0, 9.6), iso(8.2, 3.4, 2.8), iso(8.2, -4.0, 3.0)],
        'rgba(220, 208, 182, 0.62)',
        '#706248',
        0.95
      );
      for (const fy of [-2.4, 0.2, 2.6]) {
        const fp = iso(7.8, fy, 6.6);
        ctx.fillStyle = '#99d5ed'; ctx.strokeStyle = '#1d455c'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.ellipse(fp.x, fp.y, 2.2, 4.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // Small wooden skiff / rowboat resting upright on sawhorses in the yard
      const bp = iso(-3.8, 8.6, 1.0);
      ctx.fillStyle = '#8f5a2b'; ctx.strokeStyle = '#3b210d'; ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(bp.x, bp.y, 8.5, 3.4, -0.18, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#bd854d';
      ctx.beginPath();
      ctx.ellipse(bp.x, bp.y - 0.8, 6.2, 1.9, -0.18, 0, Math.PI * 2);
      ctx.fill();
      drawOakBarrel(ctx, 2.8, 7.6, 0);
      break;
    }

    // ==================== HUNTER HUT (Woodland Steep-Thatched Ranger Lodge + Trophy Porch + Pelt Frame) ====================
    case 'hunter': {
      drawCompoundTerrace(ctx, 40, 20, 'cobble');

      drawMonumentalBox(ctx, -10.8, -8.5, 0, 14.8, 13.2, 10.0, {
        leftCol: '#a87240', rightCol: '#7d522a', style: 'logs', plinth: true, quoins: false, seed: 200,
      });
      drawChimneyStack(ctx, -8.5, -6.5, 13.0, 7.5, '#787067');
      drawDetailedGableRoof(ctx, -10.8, -8.5, 10.0, 14.8, 13.2, 10.2, {
        ridgeAxis: 'y', sunCol: '#a67b42', shadeCol: '#735328', gableCol: '#a87240', gableStyle: 'plain', texture: 'thatch', overhang: 1.9, seed: 201,
      });
      drawRoofDormer(ctx, 'SE', 1.0, -4.2, 12.0, 3.8, 2.8, 3.2, {
        wallCol: '#b07844', roofCol: '#99703b', shutterCol: '#325e2e',
      });
      drawPorchAwning(ctx, 'SW', -9.2, 4.7, 0, 11.5, 3.5, 6.0, 2.0, { col1: '#704923', posts: 3 });
      drawRomanArchDoor(ctx, 'SW', -10.8, 4.7, 0, 5.0, 4.8, 6.4, { arched: true });

      const ant = iso(-3.4, 5.2, 14.2);
      ctx.strokeStyle = '#f5eee0'; ctx.lineWidth = 2.3; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ant.x, ant.y); ctx.quadraticCurveTo(ant.x - 8, ant.y - 4, ant.x - 12, ant.y - 10);
      ctx.moveTo(ant.x - 6, ant.y - 4.2); ctx.lineTo(ant.x - 5.5, ant.y - 9.2);
      ctx.moveTo(ant.x - 9, ant.y - 6.5); ctx.lineTo(ant.x - 8.5, ant.y - 11.0);
      ctx.moveTo(ant.x, ant.y); ctx.quadraticCurveTo(ant.x + 8, ant.y - 4, ant.x + 12, ant.y - 10);
      ctx.moveTo(ant.x + 6, ant.y - 4.2); ctx.lineTo(ant.x + 5.5, ant.y - 9.2);
      ctx.moveTo(ant.x + 9, ant.y - 6.5); ctx.lineTo(ant.x + 8.5, ant.y - 11.0);
      ctx.stroke();

      seg(ctx, iso(7.6, -4.2, 0), iso(7.6, -4.2, 10.2), '#593618', 2.6);
      seg(ctx, iso(7.6, 5.2, 0), iso(7.6, 5.2, 10.2), '#593618', 2.6);
      seg(ctx, iso(7.6, -4.2, 9.5), iso(7.6, 5.2, 9.5), '#754922', 2.2);
      poly(ctx, [iso(7.6, -3.0, 8.8), iso(7.6, 4.0, 8.8), iso(7.6, 3.4, 2.0), iso(7.6, -2.4, 2.0)], '#bd783c', '#4a290f', 1.0);
      break;
    }

    // ==================== BARBECUE (Roman Stone Grill Pavilion + Brick Fire-Pit + Roasting Spit + Firewood!) ====================
    case 'barbecue': {
      drawCompoundTerrace(ctx, 41, 20.5, 'cobble');

      // Cozy timber-and-stone prep kitchen hut in back
      drawMonumentalBox(ctx, -10.8, -8.8, 0, 12.6, 11.0, 9.2, {
        leftCol: '#efe2c6', rightCol: '#c4b495', style: 'fachwerk', plinth: true, seed: 205,
      });
      drawChimneyStack(ctx, -8.6, -6.5, 12.0, 8.5, '#a64d32');
      drawDetailedGableRoof(ctx, -10.8, -8.8, 9.2, 12.6, 11.0, 7.6, {
        ridgeAxis: 'x', sunCol: '#bf4c2a', shadeCol: '#8a3218', gableCol: '#efe2c6', texture: 'tiles', overhang: 1.7, seed: 206,
      });
      drawRomanArchDoor(ctx, 'SE', 1.8, -8.8, 0, 3.2, 4.4, 6.0, { arched: true });
      drawPanedWindow(ctx, 'SW', -10.8, 2.2, 4.4, 3.4, 3.2, 2.8, { glow: true, shutterCol: '#9c3a22' });

      // Open-air stone & brick Barbecue Hearth Pit in the sunlit front courtyard!
      drawMonumentalBox(ctx, -2.2, 2.8, 0, 9.4, 6.2, 3.6, {
        leftCol: '#b35539', rightCol: '#853c27', topCol: '#362218', style: 'stone', drawTop: true, eaveShadow: false, quoins: false, seed: 207,
      });
      // Glowing charcoal ember bed on top of the brick grill
      const fp = iso(2.5, 5.9, 3.9);
      ctx.fillStyle = '#d94d1a';
      ctx.beginPath(); ctx.ellipse(fp.x, fp.y, 9.2, 4.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb838';
      ctx.beginPath(); ctx.ellipse(fp.x, fp.y, 5.8, 2.5, 0, 0, Math.PI * 2); ctx.fill();

      // Iron spit uprights & roasting skewer with sizzling golden roast
      seg(ctx, iso(-0.8, 5.8, 3.6), iso(-0.8, 5.8, 8.4), '#2c3238', 2.0);
      seg(ctx, iso(5.8, 5.8, 3.6), iso(5.8, 5.8, 8.4), '#2c3238', 2.0);
      seg(ctx, iso(-1.4, 5.8, 7.2), iso(6.4, 5.8, 7.2), '#525b66', 1.8);
      const rp = iso(2.5, 5.8, 7.2);
      ctx.fillStyle = '#b5491c'; ctx.strokeStyle = '#4f1b06'; ctx.lineWidth = 0.95;
      ctx.beginPath(); ctx.ellipse(rp.x, rp.y, 6.8, 3.4, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8954a';
      ctx.beginPath(); ctx.ellipse(rp.x - 1.2, rp.y - 0.8, 3.2, 1.3, -0.25, 0, Math.PI * 2); ctx.fill();

      // Timber canopy awning sheltering the grill
      drawPorchAwning(ctx, 'SE', 1.8, -4.2, 0, 7.2, 4.2, 7.4, 2.0, { col1: '#b84225', col2: '#f7efd9', posts: 2 });

      // Chopped firewood logs & serving barrel beside the grill
      for (let k = 0; k < 3; k++) {
        seg(ctx, iso(-9.2, 5.8 + k * 1.1, 0.8), iso(-5.2, 5.8 + k * 1.1, 0.8), '#7a4822', 2.6);
      }
      seg(ctx, iso(-8.8, 6.4, 2.0), iso(-5.6, 6.4, 2.0), '#945a2c', 2.5);
      drawOakBarrel(ctx, 8.6, 1.8, 0);
      break;
    }

    // ==================== SAWMILL (Two-Story River-Sluice Watermill + Hoist Loft + Open Saw-Frame Hall) ====================
    case 'sawmill': {
      drawCompoundTerrace(ctx, 46, 23, 'cobble');

      drawMonumentalBox(ctx, -12.5, -10.2, 0, 17.0, 14.2, 12.2, {
        leftCol: '#ebdab4', rightCol: '#c2b08a', style: 'fachwerk', plinth: true, seed: 210,
      });
      drawDetailedGableRoof(ctx, -12.5, -10.2, 12.2, 17.0, 14.2, 9.6, {
        ridgeAxis: 'x', sunCol: '#9c5d2c', shadeCol: '#6e3f1a', gableCol: '#ebdab4', texture: 'shingles', overhang: 1.8, seed: 211,
      });
      drawRoofDormer(ctx, 'SW', -6.5, 0.8, 14.4, 4.2, 3.0, 3.4, {
        wallCol: '#efe0bd', roofCol: '#a66431', shutterCol: '#633d1a',
      });
      seg(ctx, iso(4.5, -3.1, 18.2), iso(8.2, -3.1, 18.2), '#543115', 2.6);
      seg(ctx, iso(7.6, -3.1, 18.2), iso(7.6, -3.1, 11.5), '#dfd2b4', 1.3);

      drawRomanArchDoor(ctx, 'SE', 4.5, -10.2, 0, 4.2, 5.2, 7.0, { arched: false, openDark: true });
      drawPanedWindow(ctx, 'SW', -12.5, 4.0, 5.6, 2.5, 3.8, 3.4);

      drawPorchAwning(ctx, 'SW', -11.5, 4.0, 0, 14.5, 6.8, 7.8, 2.4, { col1: '#8f5524', posts: 3 });

      for (let tier = 0; tier < 3; tier++) {
        drawMonumentalBox(ctx, -10.2, 5.6, tier * 1.8, 9.2, 4.2, 1.65, {
          leftCol: '#ebc373', rightCol: '#bf9540', topCol: '#f7d894', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
        });
      }

      drawMonumentalBox(ctx, 4.5, -8.8, 0, 3.4, 8.6, 3.8, {
        leftCol: '#b3aba0', rightCol: '#878076', topCol: '#1f5c80', style: 'stone', drawTop: true, eaveShadow: false, quoins: false, seed: 212,
      });
      seg(ctx, iso(6.2, -4.5, 3.4), iso(6.2, -4.5, 7.0), '#543317', 2.8);

      drawMonumentalBox(ctx, 8.6, -1.8, 0, 3.2, 8.8, 2.5, {
        leftCol: '#deb276', rightCol: '#73451e', topCol: '#8f582a', style: 'plaster', drawTop: true, eaveShadow: false, quoins: false,
      });
      break;
    }

    // ==================== WINDMILL (Monumental Smock-Tower Mill + Attached Miller's Cottage Wing + Sails) ====================
    case 'mill': {
      drawCompoundTerrace(ctx, 45, 22.5, 'cobble');

      drawMonumentalBox(ctx, -13.0, -5.5, 0, 9.5, 11.5, 8.8, {
        leftCol: '#efe5cd', rightCol: '#c4ba9f', style: 'fachwerk', plinth: true, seed: 220,
      });
      drawDetailedGableRoof(ctx, -13.0, -5.5, 8.8, 9.5, 11.5, 6.6, {
        ridgeAxis: 'y', sunCol: '#b84c30', shadeCol: '#85311c', gableCol: '#efe5cd', texture: 'tiles', seed: 221,
      });
      drawPanedWindow(ctx, 'SW', -13.0, 6.0, 3.5, 3.0, 3.4, 2.8, { flowerbox: true });

      drawMonumentalTower(ctx, 1.5, -0.5, 0, 7.2, 7.2, { col: '#b3aca0', stone: true });
      const b = iso(1.5, -0.5, 7.0);
      const t = iso(1.5, -0.5, 25.5);
      const rxB = 7.0 * 2.34 * 1.22;
      const ryB = 7.0 * 1.15 * 1.22;
      const rxT = 4.6 * 2.34 * 1.22;
      const ryT = 4.6 * 1.15 * 1.22;

      const grad = ctx.createLinearGradient(b.x - rxB, 0, b.x + rxB, 0);
      grad.addColorStop(0, '#f7f0e1');
      grad.addColorStop(0.45, '#e3d8bf');
      grad.addColorStop(1, '#a89b80');
      ctx.fillStyle = grad; ctx.strokeStyle = 'rgba(65,52,36,0.65)'; ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, rxB, ryB, 0, 0, Math.PI);
      ctx.lineTo(t.x - rxT, t.y);
      ctx.ellipse(t.x, t.y, rxT, ryT, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(b.x + rxB, b.y);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      ctx.strokeStyle = '#633d1d'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(b.x, b.y - 2.5, rxB + 3.2, ryB + 1.6, 0, 0.05, Math.PI - 0.05); ctx.stroke();

      const dr = iso(5.2, 5.6, 0);
      ctx.fillStyle = '#4a2b12'; ctx.strokeStyle = '#261407'; ctx.lineWidth = 0.95;
      ctx.beginPath(); ctx.arc(dr.x, dr.y - 9.5, 4.6, Math.PI, 0); ctx.lineTo(dr.x + 4.6, dr.y); ctx.lineTo(dr.x - 4.6, dr.y); ctx.closePath(); ctx.fill(); ctx.stroke();

      drawDetailedConeRoof(ctx, 1.5, -0.5, 25.2, 5.2, 9.2, '#82522d');
      drawGrainSack(ctx, 8.8, 3.2, 0);
      drawGrainSack(ctx, 10.6, 1.0, 0);
      drawGrainSack(ctx, -5.5, 8.2, 0);
      drawOakBarrel(ctx, -9.2, 8.0, 0);
      break;
    }

    // ==================== BAKERY (Two-Story Guild Bakehouse + Dormer + Domed Brick Oven + Striped Market Awning) ====================
    case 'bakery': {
      drawCompoundTerrace(ctx, 45, 22.5, 'cobble');

      drawMonumentalBox(ctx, -11.8, -9.5, 0, 16.0, 14.2, 12.0, {
        leftCol: '#f2e8cf', rightCol: '#c9bca0', style: 'fachwerk', plinth: true, seed: 230,
      });
      drawChimneyStack(ctx, -9.5, -7.0, 15.5, 9.5, '#a64f37');
      drawDetailedGableRoof(ctx, -11.8, -9.5, 12.0, 16.0, 14.2, 9.6, {
        ridgeAxis: 'x', sunCol: '#bd5032', shadeCol: '#87341c', gableCol: '#f2e8cf', texture: 'tiles', overhang: 1.8, seed: 231,
      });
      drawRoofDormer(ctx, 'SW', -6.2, 1.4, 14.2, 4.2, 3.0, 3.5, {
        wallCol: '#f5ebd4', roofCol: '#c45536', shutterCol: '#9e3f2b',
      });
      drawHangingGuildSign(ctx, 'SW', -10.5, 4.7, 10.2, '#d99b2b', '#fff3c4');
      drawRomanArchDoor(ctx, 'SW', -11.8, 4.7, 0, 2.2, 4.6, 6.6, { arched: true });
      drawPanedWindow(ctx, 'SW', -11.8, 4.7, 5.2, 9.8, 3.8, 3.2, { flowerbox: true, shutterCol: '#9e3f2b' });

      drawMonumentalBox(ctx, 4.2, -5.5, 0, 8.2, 9.5, 5.8, {
        leftCol: '#b0563a', rightCol: '#853d27', topCol: '#9e4c33', style: 'stone', drawTop: true, eaveShadow: false, quoins: false, seed: 232,
      });
      drawDetailedConeRoof(ctx, 8.3, -0.8, 5.8, 3.7, 5.8, '#ab4a30');

      drawPorchAwning(ctx, 'SW', -4.8, 4.7, 0, 8.8, 4.0, 5.8, 1.8, { col1: '#c4412d', col2: '#f7f0de', posts: 2 });
      drawMonumentalBox(ctx, -4.2, 5.8, 0, 7.6, 2.8, 2.7, {
        leftCol: '#a36b37', rightCol: '#784d24', topCol: '#c4995a', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
      });
      for (const lx of [-2.4, 0.0, 2.2]) {
        const lp = iso(lx, 7.2, 3.1);
        ctx.fillStyle = '#de9233'; ctx.strokeStyle = '#5e330e'; ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.ellipse(lp.x, lp.y, 3.4, 2.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f7cf80';
        ctx.beginPath(); ctx.ellipse(lp.x - 0.6, lp.y - 0.5, 1.7, 0.7, 0, 0, Math.PI * 2); ctx.fill();
      }
      drawGrainSack(ctx, -8.8, 8.0, 0);
      break;
    }

    // ==================== BREWERY (Cross-Gabled Tavern Brewhouse + Copper Kettle Tower + Hop Vines + Cask Porch) ====================
    case 'brewery': {
      drawCompoundTerrace(ctx, 45, 22.5, 'cobble');

      drawMonumentalBox(ctx, -11.8, -9.5, 0, 16.5, 14.5, 12.4, {
        leftCol: '#ede0c2', rightCol: '#c2b497', style: 'fachwerk', plinth: true, seed: 240,
      });
      drawChimneyStack(ctx, -8.8, -7.2, 16.5, 9.5, '#b56c36');
      drawDetailedGableRoof(ctx, -11.8, -9.5, 12.4, 16.5, 14.5, 9.8, {
        ridgeAxis: 'y', sunCol: '#9e5721', shadeCol: '#703b13', gableCol: '#ede0c2', texture: 'tiles', overhang: 1.8, seed: 241,
      });
      drawRoofDormer(ctx, 'SE', 1.2, -4.5, 14.6, 4.0, 2.8, 3.3, {
        wallCol: '#f0e3c6', roofCol: '#a85e25', shutterCol: '#386632',
      });

      drawDomedRotunda(ctx, -11.5, -1.5, 0, 3.6, 8.8, 4.4, {
        drumCol: '#bfb39e', domeCol: '#b86832', ribCol: '#ebad6b',
      });
      drawClimbingIvy(ctx, 'SW', -9.2, 5.0, 0.8, 10.5, 31);
      drawHangingGuildSign(ctx, 'SW', -3.5, 5.0, 13.8, '#cf9223', '#fff7dc');
      drawRomanArchDoor(ctx, 'SW', -11.8, 5.0, 0, 5.8, 4.8, 6.8, { arched: true });

      drawPorchAwning(ctx, 'SE', 4.7, -5.8, 0, 9.8, 4.2, 6.4, 2.0, { col1: '#8c4c1c', posts: 3 });
      drawOakBarrel(ctx, 6.8, -3.2, 0);
      drawOakBarrel(ctx, 6.8, 1.4, 0);
      drawOakBarrel(ctx, 9.8, -0.8, 0);
      drawOakBarrel(ctx, 8.2, -0.8, 4.2);
      drawGrainSack(ctx, -7.5, 8.2, 0);
      break;
    }

    // ==================== SLAUGHTERHOUSE (Roman Macellum Guildhall + Brick Smokehouse Tower + Striped Market Arcade) ====================
    case 'slaughterhouse': {
      drawCompoundTerrace(ctx, 44, 22, 'cobble');

      drawMonumentalBox(ctx, -11.5, -9.2, 0, 16.5, 14.5, 11.8, {
        leftCol: '#f0e7db', rightCol: '#c7beb2', style: 'fachwerk', plinth: true, seed: 250,
      });
      drawDetailedGableRoof(ctx, -11.5, -9.2, 11.8, 16.5, 14.5, 9.2, {
        ridgeAxis: 'x', sunCol: '#a63832', shadeCol: '#73211d', gableCol: '#f0e7db', texture: 'tiles', overhang: 1.8, seed: 251,
      });
      drawRoofDormer(ctx, 'SW', -5.5, 2.0, 13.8, 4.0, 2.8, 3.4, {
        wallCol: '#f2eae0', roofCol: '#b03d37', shutterCol: '#70201d',
      });
      drawMonumentalTower(ctx, 5.6, -5.8, 0, 3.2, 18.5, { col: '#9e5340', stone: true });
      drawDetailedConeRoof(ctx, 5.6, -5.8, 18.5, 3.5, 6.2, '#434b54');
      drawRomanArchDoor(ctx, 'SE', 5.0, -9.2, 0, 6.5, 4.8, 6.6, { arched: true });

      drawPorchAwning(ctx, 'SW', -10.5, 5.3, 0, 14.5, 4.2, 6.2, 2.0, { col1: '#bf3434', col2: '#f5eee0', posts: 3 });
      drawMonumentalBox(ctx, -9.2, 6.2, 0, 11.8, 2.5, 2.8, {
        leftCol: '#b07c46', rightCol: '#855a2d', topCol: '#dbb27d', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
      });
      for (const hx of [-6.5, -3.0, 0.5]) {
        const hp = iso(hx, 7.5, 4.8);
        ctx.fillStyle = '#ba3838'; ctx.strokeStyle = '#4a1212'; ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.ellipse(hp.x, hp.y, 2.5, 3.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      drawOakBarrel(ctx, 5.8, 8.2, 0);
      break;
    }

    // ==================== IRON SMELTER (Buttressed Blast-Furnace Foundry + Casting Shed + Coal & Ingots) ====================
    case 'smelter': {
      drawCompoundTerrace(ctx, 46, 23, 'stone');

      drawBatteredStonePlinth(ctx, -11.8, -9.5, 0, 16.8, 14.8, 2.8, 1.1, '#756f68', 259);
      drawMonumentalBox(ctx, -11.8, -9.5, 2.8, 16.8, 14.8, 9.6, {
        leftCol: '#8f8880', rightCol: '#69625b', style: 'darkstone', plinth: false, seed: 260,
      });
      drawStoneButtress(ctx, 'SW', -10.8, 5.3, 2.8, 2.2, 1.5, 8.2, '#827b74');
      drawMonumentalBox(ctx, -10.2, -8.2, 12.4, 5.4, 5.4, 15.6, {
        leftCol: '#786b62', rightCol: '#524841', topCol: '#1f1a17', style: 'darkstone', drawTop: true, eaveShadow: false, seed: 261,
      });
      for (const bz of [16.5, 21.5, 25.8]) {
        seg(ctx, iso(-10.3, -2.7, bz), iso(-4.7, -2.7, bz), '#2a2f35', 2.2);
        seg(ctx, iso(-4.7, -2.7, bz), iso(-4.7, -8.3, bz), '#1e2226', 2.2);
      }
      drawDetailedGableRoof(ctx, -11.8, -9.5, 12.4, 16.8, 14.8, 8.4, {
        ridgeAxis: 'x', sunCol: '#4a4642', shadeCol: '#302d2a', gableCol: '#807972', gableStyle: 'stone', texture: 'slate', overhang: 1.7, seed: 262,
      });
      drawRomanArchDoor(ctx, 'SE', 5.0, -9.5, 0, 5.0, 5.0, 6.8, { arched: true, openDark: true });
      drawPanedWindow(ctx, 'SW', -11.8, 5.3, 6.2, 10.5, 3.4, 3.0, { glow: true, shutters: false });

      drawPorchAwning(ctx, 'SW', -7.5, 5.3, 0, 11.2, 3.8, 6.0, 1.8, { col1: '#45403c', posts: 3 });

      const cp = iso(9.5, -2.0, 0);
      ctx.fillStyle = '#1f2228'; ctx.strokeStyle = '#101216'; ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.arc(cp.x, cp.y, 9.2, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#434b57';
      ctx.beginPath(); ctx.arc(cp.x - 2.5, cp.y - 3.6, 3.4, Math.PI, 0); ctx.fill();

      for (let tier = 0; tier < 3; tier++) {
        drawMonumentalBox(ctx, 6.8, 2.8, tier * 1.65, 5.0, 3.0, 1.55, {
          leftCol: '#aebcc9', rightCol: '#758391', topCol: '#dce7f2', style: 'plaster', drawTop: true, eaveShadow: false, quoins: false,
        });
      }
      break;
    }

    // ==================== ARMORY (Royal Weaponsmith Hall + Open Forge Veranda + Anvil + Weapon Rack) ====================
    case 'armory': {
      drawCompoundTerrace(ctx, 45, 22.5, 'stone');

      drawBatteredStonePlinth(ctx, -11.8, -9.5, 0, 16.2, 14.8, 2.6, 1.0, '#a39f98', 269);
      drawMonumentalBox(ctx, -11.8, -9.5, 2.6, 16.2, 14.8, 9.8, {
        leftCol: '#c2bfb8', rightCol: '#918e87', style: 'stone', plinth: false, quoins: true, seed: 270,
      });
      drawChimneyStack(ctx, 0.5, -7.2, 15.5, 11.2, '#6c7075');
      drawDetailedGableRoof(ctx, -11.8, -9.5, 12.4, 16.2, 14.8, 9.2, {
        ridgeAxis: 'y', sunCol: '#424e5c', shadeCol: '#2c3540', gableCol: '#c2bfb8', gableStyle: 'stone', texture: 'slate', overhang: 1.8, seed: 271,
      });
      drawRoofDormer(ctx, 'SE', 1.2, -4.5, 14.4, 4.0, 2.8, 3.3, {
        wallCol: '#ccc9c2', roofCol: '#4a5766', shutterCol: fInfo.dark,
      });
      drawRomanArchDoor(ctx, 'SW', -11.8, 5.3, 0, 5.2, 5.0, 6.8, { arched: true });
      drawPanedWindow(ctx, 'SW', -11.8, 5.3, 5.4, 11.4, 3.0, 3.0, { glow: true, shutters: false });

      const em = iso(-3.7, 5.6, 15.6);
      ctx.strokeStyle = '#e6eef7'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(em.x - 7.5, em.y - 6.2); ctx.lineTo(em.x + 7.5, em.y + 6.2);
      ctx.moveTo(em.x + 7.5, em.y - 6.2); ctx.lineTo(em.x - 7.5, em.y + 6.2);
      ctx.stroke();
      ctx.fillStyle = fInfo.color; ctx.strokeStyle = '#d9b13b'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(em.x, em.y, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      drawPorchAwning(ctx, 'SE', 4.4, -5.8, 0, 10.2, 4.8, 6.6, 2.0, { col1: '#424e5c', posts: 3 });
      drawMonumentalTower(ctx, 7.4, -0.8, 0, 2.0, 2.9, { col: '#704620', stone: false });
      const anv = iso(7.4, -0.8, 3.5);
      poly(
        ctx,
        [
          { x: anv.x - 7.5, y: anv.y - 3.0 },
          { x: anv.x + 8.2, y: anv.y - 3.0 },
          { x: anv.x + 4.5, y: anv.y + 1.8 },
          { x: anv.x - 4.5, y: anv.y + 1.8 },
        ],
        '#323840',
        '#16191d',
        1.0
      );
      drawOakBarrel(ctx, 7.6, 4.8, 0);
      break;
    }

    // ==================== MINT (Imperial Roman Travertine Treasury Temple + Bronze/Gold Rotunda + Corinthian Portico) ====================
    case 'mint': {
      drawCompoundTerrace(ctx, 45, 22.5, 'stone');

      drawBatteredStonePlinth(ctx, -11.2, -9.2, 0, 20.4, 18.0, 2.8, 1.1, '#d6cfc0', 280);
      poly(ctx, [iso(-11.2, -9.2, 2.8), iso(9.2, -9.2, 2.8), iso(9.2, 8.8, 2.8), iso(-11.2, 8.8, 2.8)], '#ebe5d8');

      drawMonumentalBox(ctx, -10.0, -8.0, 2.8, 18.0, 14.0, 11.6, {
        leftCol: '#f5f0e4', rightCol: '#cfc9ba', style: 'marble', quoins: true, seed: 281,
      });
      drawChimneyStack(ctx, 4.2, -6.2, 16.5, 8.2, '#baa057');
      drawRomanArchDoor(ctx, 'SW', -10.0, 6.0, 2.8, 6.4, 5.2, 7.2, { arched: true, doorCol: '#7a591c', stoneTrim: '#faf6ed' });

      for (const cx of [-8.8, -3.6, 1.6, 6.8]) {
        drawMonumentalTower(ctx, cx, 7.8, 2.8, 1.15, 11.2, { col: '#f7f3ea', stone: false });
        drawMonumentalTower(ctx, cx, 7.8, 13.6, 1.4, 0.9, { col: '#dfc068', stone: false });
      }
      drawDetailedGableRoof(ctx, -10.4, -8.4, 14.4, 18.8, 17.0, 8.2, {
        ridgeAxis: 'y', sunCol: '#c9992e', shadeCol: '#916b17', gableCol: '#f7f3ea', gableStyle: 'plain', texture: 'tiles', seed: 282,
      });
      drawDomedRotunda(ctx, -1.0, -1.0, 18.5, 4.2, 2.5, 5.8, {
        drumCol: '#f5f0e4', domeCol: '#c9982c', ribCol: '#fae596',
      });

      const cn = iso(-1.0, 9.0, 17.8);
      ctx.fillStyle = '#f2d463'; ctx.strokeStyle = '#7d5408'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cn.x, cn.y, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      drawTerracottaAmphora(ctx, 9.2, 5.5, 0);
      break;
    }

    // ==================== STOREHOUSE (Dual-Dormer Roman Horreum Trade Depot + Terracotta Roof + Loading Dock) ====================
    case 'storehouse': {
      drawCompoundTerrace(ctx, 50, 25, 'stone');

      drawBatteredStonePlinth(ctx, -13.0, -10.8, 0, 22.0, 16.5, 2.8, 1.0, '#b5ae9f', 289);
      drawMonumentalBox(ctx, -13.0, -10.8, 2.8, 22.0, 16.5, 10.2, {
        leftCol: '#efe3c8', rightCol: '#c4b69b', style: 'fachwerk', plinth: false, seed: 290,
      });
      drawDetailedGableRoof(ctx, -13.0, -10.8, 13.0, 22.0, 16.5, 9.8, {
        ridgeAxis: 'x', sunCol: '#b34b30', shadeCol: '#7d301b', gableCol: '#efe3c8', texture: 'tiles', overhang: 1.8, seed: 291,
      });
      drawRoofDormer(ctx, 'SW', -8.5, 2.2, 15.2, 4.2, 3.0, 3.5, {
        wallCol: '#f2e6cc', roofCol: '#bd5034', shutterCol: fInfo.dark,
      });
      drawRoofDormer(ctx, 'SW', 0.5, 2.2, 15.2, 4.2, 3.0, 3.5, {
        wallCol: '#f2e6cc', roofCol: '#bd5034', shutterCol: fInfo.dark,
      });

      drawPorchAwning(ctx, 'SW', -12.0, 5.7, 0, 19.8, 3.8, 7.2, 2.2, { col1: fInfo.dark, col2: '#efe8d5', posts: 4 });
      drawRomanArchDoor(ctx, 'SW', -13.0, 5.7, 0, 3.0, 5.6, 7.2, { arched: true });
      drawRomanArchDoor(ctx, 'SW', -13.0, 5.7, 0, 12.5, 5.6, 7.2, { arched: true });

      seg(ctx, iso(9.0, -2.5, 18.2), iso(13.2, -2.5, 18.2), '#543216', 2.8);
      seg(ctx, iso(12.5, -2.5, 18.2), iso(12.5, -2.5, 9.5), '#dbd0b4', 1.4);
      drawWoodenCrate(ctx, 11.2, -3.8, 6.8, 2.6);

      drawWoodenCrate(ctx, 10.2, 2.2, 0, 3.0);
      drawOakBarrel(ctx, -10.5, 10.2, 0);
      drawTerracottaAmphora(ctx, -7.8, 10.5, 0);
      drawGrainSack(ctx, -4.5, 10.5, 0);
      break;
    }

    // ==================== FARM (Weathered Reed-Thatch Tithe-Barn + Stone Silo + Farmhouse + Conical Hayricks!) ====================
    case 'farm': {
      drawCompoundTerrace(ctx, 56, 28, 'cobble');
      drawSplitRailFence(ctx, -15.5, 2.0, -15.5, 14.2, 0, 3);

      // Colossal Shaggy Reed-Thatched Tithe Barn with Hayloft Dormer
      drawMonumentalBox(ctx, -14.5, -12.5, 0, 21.5, 16.2, 13.6, {
        leftCol: '#f0e6cd', rightCol: '#c7bba1', style: 'fachwerk', plinth: true, seed: 300,
      });
      drawDetailedGableRoof(ctx, -14.5, -12.5, 13.6, 21.5, 16.2, 12.2, {
        ridgeAxis: 'x', sunCol: '#c99f49', shadeCol: '#8f6d29', gableCol: '#f0e6cd', texture: 'thatch', overhang: 2.1, seed: 301,
      });
      drawRoofDormer(ctx, 'SW', -6.5, 0.2, 16.2, 4.4, 3.2, 3.6, {
        wallCol: '#f0e6cd', roofCol: '#bf9540', shutterCol: '#4f7330',
      });

      // Cylindrical Stone Grain Silo Tower with Conical Thatch Roof
      drawMonumentalTower(ctx, 9.2, -8.5, 0, 3.8, 15.5, { col: '#c7bfb0', stone: true });
      drawDetailedConeRoof(ctx, 9.2, -8.5, 15.5, 4.2, 7.6, '#bf9643');

      // Attached Terracotta-Tiled Farmhouse Wing + Brick Chimney
      drawMonumentalBox(ctx, -14.5, 3.7, 0, 12.2, 10.2, 10.0, {
        leftCol: '#ebe0c5', rightCol: '#c2b59b', style: 'fachwerk', plinth: true, seed: 302,
      });
      drawChimneyStack(ctx, -12.5, 6.0, 12.5, 7.2, '#a34f37');
      drawDetailedGableRoof(ctx, -14.5, 3.7, 10.0, 12.2, 10.2, 7.2, {
        ridgeAxis: 'y', sunCol: '#bd5033', shadeCol: '#87331d', gableCol: '#ebe0c5', texture: 'tiles', seed: 303,
      });
      drawPanedWindow(ctx, 'SW', -14.5, 13.9, 4.2, 4.0, 3.8, 3.2, { flowerbox: true });
      drawClimbingIvy(ctx, 'SW', -3.5, 13.9, 0.5, 8.5, 53);

      drawRomanArchDoor(ctx, 'SE', 7.0, -12.5, 0, 6.2, 7.4, 8.8, { arched: false, doorCol: '#573316' });

      // Realistic Conical Thatched Hayricks around Center Poles (replaces yellow cubes!)
      drawConicalHayrick(ctx, 2.4, 9.8, 0, 3.1, 6.8);
      drawConicalHayrick(ctx, 8.4, 8.6, 0, 2.7, 5.8);
      drawGrainSack(ctx, -1.2, 13.2, 0);
      break;
    }

    // ==================== PIG FARM (Thatched Barn & Keeper's Wing + Feed Porch + Split-Rail Pig Paddock) ====================
    case 'pigfarm': {
      drawCompoundTerrace(ctx, 55, 27.5, 'mud');

      drawMonumentalBox(ctx, -14.5, -12.0, 0, 16.0, 15.8, 11.8, {
        leftCol: '#ede2c7', rightCol: '#c4b89d', style: 'fachwerk', plinth: true, seed: 310,
      });
      drawDetailedGableRoof(ctx, -14.5, -12.0, 11.8, 16.0, 15.8, 10.4, {
        ridgeAxis: 'x', sunCol: '#b8763e', shadeCol: '#855124', gableCol: '#ede2c7', texture: 'thatch', overhang: 1.9, seed: 311,
      });
      drawRoofDormer(ctx, 'SW', -8.8, 0.5, 14.0, 4.0, 2.8, 3.4, {
        wallCol: '#f0e5cb', roofCol: '#ad6d37', shutterCol: '#633f1d',
      });
      drawPorchAwning(ctx, 'SW', -13.5, 3.8, 0, 13.5, 3.6, 6.0, 2.0, { col1: '#804f24', posts: 3 });
      drawRomanArchDoor(ctx, 'SE', 1.5, -12.0, 0, 5.4, 5.0, 6.8, { arched: false });

      drawSplitRailFence(ctx, 1.5, 10.4, 14.8, 10.4, 0, 4);
      drawSplitRailFence(ctx, 14.8, -6.5, 14.8, 10.4, 0, 4);
      drawSplitRailFence(ctx, 1.5, -6.5, 14.8, -6.5, 0, 4);

      drawMonumentalBox(ctx, 3.8, -3.8, 0, 6.6, 2.6, 1.8, {
        leftCol: '#825126', rightCol: '#5e3818', topCol: '#cfb372', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
      });
      for (const [px, py, dir] of [[5.0, 2.2, 1], [11.0, 5.5, -1], [10.4, -0.8, 1], [6.2, 6.8, 1], [12.0, 2.0, -1]]) {
        const pp = iso(px, py, 0);
        ctx.save();
        ctx.translate(pp.x, pp.y);
        ctx.scale(dir * 1.18, 1.18);
        ctx.fillStyle = 'rgba(20,14,8,0.28)';
        ctx.beginPath(); ctx.ellipse(0, 0.8, 5.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();
        const pg = ctx.createRadialGradient(-1, -4.5, 1, 0, -3, 6);
        pg.addColorStop(0, '#f7c8cf');
        pg.addColorStop(0.65, '#e38f99');
        pg.addColorStop(1, '#ab5a65');
        ctx.fillStyle = pg; ctx.strokeStyle = '#632d35'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(0, -3.2, 5.2, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f0aab2';
        ctx.beginPath(); ctx.arc(4.5, -3.0, 2.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#241215';
        ctx.beginPath(); ctx.arc(4.4, -3.8, 0.65, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      drawOakBarrel(ctx, -5.5, 9.2, 0);
      break;
    }

    // ==================== TOOLSMITH / METALWORKS (Half-Timbered Tool Forge + Grindstone Veranda + Planks & Iron Rack) ====================
    case 'metalworks': {
      drawCompoundTerrace(ctx, 45, 22.5, 'cobble');

      drawBatteredStonePlinth(ctx, -11.5, -9.2, 0, 16.0, 14.5, 2.4, 1.0, '#9c968d', 340);
      drawMonumentalBox(ctx, -11.5, -9.2, 2.4, 16.0, 14.5, 9.8, {
        leftCol: '#ebe0c8', rightCol: '#c2b69d', style: 'fachwerk', plinth: false, seed: 341,
      });
      drawChimneyStack(ctx, -8.5, -6.5, 15.2, 10.5, '#8a4c3a');
      drawDetailedGableRoof(ctx, -11.5, -9.2, 12.2, 16.0, 14.5, 9.0, {
        ridgeAxis: 'x', sunCol: '#4c5b69', shadeCol: '#313d47', gableCol: '#ebe0c8', texture: 'slate', overhang: 1.8, seed: 342,
      });
      drawRoofDormer(ctx, 'SW', -5.5, 1.6, 14.2, 4.0, 2.8, 3.3, {
        wallCol: '#f0e5cd', roofCol: '#566675', shutterCol: '#5e3b1d',
      });
      drawHangingGuildSign(ctx, 'SW', -10.0, 5.3, 10.4, '#47596b', '#f2cf78');
      drawRomanArchDoor(ctx, 'SW', -11.5, 5.3, 0, 5.2, 4.8, 6.8, { arched: true });
      drawPanedWindow(ctx, 'SW', -11.5, 5.3, 5.4, 10.8, 3.4, 3.0, { glow: true, shutters: false });

      // Open SE Crafting Veranda with Anvil Block & Sandstone Grindstone Trough!
      drawPorchAwning(ctx, 'SE', 4.5, -5.5, 0, 9.8, 5.0, 6.5, 2.0, { col1: '#593d25', posts: 3 });
      // Anvil on oak stump
      drawMonumentalTower(ctx, 7.6, -1.8, 0, 1.9, 2.8, { col: '#704620', stone: false });
      const anv = iso(7.6, -1.8, 3.4);
      poly(
        ctx,
        [
          { x: anv.x - 6.8, y: anv.y - 2.6 },
          { x: anv.x + 7.2, y: anv.y - 2.6 },
          { x: anv.x + 4.0, y: anv.y + 1.6 },
          { x: anv.x - 4.0, y: anv.y + 1.6 },
        ],
        '#343b42',
        '#14181c',
        1.0
      );
      // Grindstone wooden trough frame (spinning wheel drawn in live overlay!)
      drawMonumentalBox(ctx, 6.0, 2.2, 0, 4.2, 2.6, 2.6, {
        leftCol: '#7a4d25', rightCol: '#543316', topCol: '#3c5d75', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
      });
      // Stacked planks & iron ingots beside workshop
      drawMonumentalBox(ctx, -9.8, 7.2, 0, 6.4, 2.8, 2.0, {
        leftCol: '#e6b865', rightCol: '#b58b3f', topCol: '#f5d287', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
      });
      drawMonumentalBox(ctx, -2.0, 7.8, 0, 4.4, 2.6, 1.6, {
        leftCol: '#99a8b8', rightCol: '#697685', topCol: '#cad8e6', style: 'plaster', drawTop: true, eaveShadow: false, quoins: false,
      });
      break;
    }

    // ==================== DONKEY FARM (Roman Stables Barn + Hayloft + Water Trough + Split-Rail Pack-Donkey Paddock) ====================
    case 'donkeyfarm': {
      drawCompoundTerrace(ctx, 56, 28, 'cobble');

      // Warm Half-Timbered Roman Stable Barn with Terracotta Roof & Hayloft Dormer
      drawMonumentalBox(ctx, -14.5, -12.2, 0, 16.5, 15.6, 12.0, {
        leftCol: '#f0e4ca', rightCol: '#c7baa0', style: 'fachwerk', plinth: true, seed: 350,
      });
      drawDetailedGableRoof(ctx, -14.5, -12.2, 12.0, 16.5, 15.6, 10.0, {
        ridgeAxis: 'x', sunCol: '#b85334', shadeCol: '#85351e', gableCol: '#f0e4ca', texture: 'tiles', overhang: 1.9, seed: 351,
      });
      drawRoofDormer(ctx, 'SW', -8.2, 0.2, 14.4, 4.2, 3.0, 3.6, {
        wallCol: '#f2e6cc', roofCol: '#bf5737', shutterCol: '#5c3b1e',
      });
      // Wide arched stable double doors facing paddock
      drawRomanArchDoor(ctx, 'SE', 2.0, -12.2, 0, 4.8, 6.2, 7.4, { arched: true, doorCol: '#593619' });
      drawPorchAwning(ctx, 'SW', -13.2, 3.4, 0, 13.8, 3.8, 6.2, 2.0, { col1: '#8c5324', posts: 3 });
      drawConicalHayrick(ctx, -9.8, 9.6, 0, 2.8, 6.0);
      drawGrainSack(ctx, -4.5, 9.8, 0);
      drawOakBarrel(ctx, -1.8, 9.4, 0);

      // Split-rail Donkey Paddock Fence + Water Trough + Hay Rack!
      drawSplitRailFence(ctx, 2.0, 10.8, 15.2, 10.8, 0, 4);
      drawSplitRailFence(ctx, 15.2, -6.8, 15.2, 10.8, 0, 4);
      drawSplitRailFence(ctx, 2.0, -6.8, 15.2, -6.8, 0, 4);
      drawMonumentalBox(ctx, 4.2, -4.4, 0, 6.4, 2.6, 2.0, {
        leftCol: '#825226', rightCol: '#5e3818', topCol: '#3887bd', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
      });
      break;
    }

    // ==================== PEASANT HOUSE (Cozy Half-Timbered Family Cottage + Fenced Flower Garden Yard!) ====================
    case 'house': {
      drawCompoundTerrace(ctx, 40, 20, 'cobble');

      // Cozy half-timbered family cottage with steep warm clay-tile roof & dormer!
      drawBatteredStonePlinth(ctx, -10.5, -8.5, 0, 14.2, 12.2, 2.0, 0.8, '#aba395', 360);
      drawMonumentalBox(ctx, -10.5, -8.5, 2.0, 14.2, 12.2, 8.8, {
        leftCol: '#f5ecd4', rightCol: '#cfc3a7', style: 'fachwerk', plinth: false, seed: 361,
      });
      drawChimneyStack(ctx, -8.2, -6.2, 13.0, 7.6, '#a64d35');
      drawDetailedGableRoof(ctx, -10.5, -8.5, 10.8, 14.2, 12.2, 8.6, {
        ridgeAxis: 'x', sunCol: '#c45b39', shadeCol: '#8f3b21', gableCol: '#f5ecd4', texture: 'tiles', overhang: 1.7, seed: 362,
      });
      drawRoofDormer(ctx, 'SW', -5.4, 1.2, 12.6, 3.6, 2.6, 3.0, {
        wallCol: '#f7efda', roofCol: '#cc613e', shutterCol: '#3e733b',
      });
      drawRomanArchDoor(ctx, 'SE', 3.7, -8.5, 0, 4.2, 4.4, 6.2, { arched: true, doorCol: '#693d1c' });
      drawPanedWindow(ctx, 'SW', -10.5, 3.7, 4.6, 3.8, 3.6, 3.0, { flowerbox: true, shutterCol: '#3e733b' });
      drawClimbingIvy(ctx, 'SW', -9.4, 3.7, 1.0, 7.5, 61);

      // Charming Fenced Front Garden where children run & play!
      drawSplitRailFence(ctx, -9.2, 10.8, 10.5, 10.8, 0, 4);
      drawSplitRailFence(ctx, 10.5, -2.5, 10.5, 10.8, 0, 3);
      // Colorful flowerbed patches along the cottage garden
      for (const [fx, fy, col] of [
        [-6.5, 7.2, '#f25749'], [-4.2, 8.4, '#ffdf4d'], [-1.8, 7.8, '#66a8ff'],
        [2.2, 8.6, '#ff8cb8'], [5.5, 7.5, '#ffe052'], [7.4, 4.8, '#f05c4e'],
      ]) {
        const fp = iso(fx, fy, 0.2);
        ctx.fillStyle = '#478a35';
        ctx.beginPath(); ctx.ellipse(fp.x, fp.y + 1, 3.6, 1.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(fp.x - 1.2, fp.y - 1.0, 1.4, 0, Math.PI * 2);
        ctx.arc(fp.x + 1.4, fp.y - 0.6, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      drawOakBarrel(ctx, -10.2, 6.2, 0);
      break;
    }

    // ==================== VILLAGE SCHOOL (Classical Academy Hall + Ridge Bell-Tower Belfry + Courtyard) ====================
    case 'school': {
      drawCompoundTerrace(ctx, 46, 23, 'stone');

      drawBatteredStonePlinth(ctx, -12.0, -9.5, 0, 18.8, 14.8, 2.6, 1.0, '#c4bcab', 370);
      drawMonumentalBox(ctx, -12.0, -9.5, 2.6, 18.8, 14.8, 10.4, {
        leftCol: '#f2ead4', rightCol: '#c9bfaa', style: 'marble', plinth: false, quoins: true, seed: 371,
      });
      drawChimneyStack(ctx, -9.2, -6.8, 15.6, 8.2, '#9e543a');
      drawDetailedGableRoof(ctx, -12.0, -9.5, 13.0, 18.8, 14.8, 9.2, {
        ridgeAxis: 'x', sunCol: '#3f5f7a', shadeCol: '#294054', gableCol: '#f2ead4', texture: 'slate', overhang: 1.8, seed: 372,
      });

      // Iconic Wooden Schoolhouse Bell-Turret / Belfry perched right on the roof ridge!
      drawMonumentalBox(ctx, -5.0, -4.5, 20.5, 4.8, 4.8, 5.4, {
        leftCol: '#ede3c8', rightCol: '#c2b69b', style: 'fachwerk', plinth: false, eaveShadow: false, quoins: false, seed: 373,
      });
      drawPyramidalRoof(ctx, -5.4, -4.9, 25.9, 5.6, 5.6, 5.8, '#b84c30', '#85311c');

      // Welcoming arched front portal, sunlit academy windows & hanging scroll guild sign!
      drawRomanArchDoor(ctx, 'SW', -12.0, 5.3, 2.6, 7.0, 5.0, 6.8, { arched: true, doorCol: '#5c3618', stoneTrim: '#f7f1e3' });
      drawPanedWindow(ctx, 'SW', -12.0, 5.3, 6.2, 2.2, 3.4, 3.2, { flowerbox: true, shutterCol: '#2e5575' });
      drawPanedWindow(ctx, 'SW', -12.0, 5.3, 6.2, 13.4, 3.4, 3.2, { flowerbox: true, shutterCol: '#2e5575' });
      drawHangingGuildSign(ctx, 'SE', 6.8, 0.5, 11.4, '#366085', '#fff4cc');

      // Sunny courtyard wooden student bench & amphora
      drawMonumentalBox(ctx, -9.5, 7.8, 0, 6.8, 2.2, 1.8, {
        leftCol: '#9e6835', rightCol: '#754b23', topCol: '#bf8549', style: 'planks', drawTop: true, eaveShadow: false, quoins: false,
      });
      drawTerracottaAmphora(ctx, 8.2, 6.2, 0);
      break;
    }

    // ==================== MOUNTAIN MINES (Sculpted Craggy Rock Massif + Timber Adit + Shaft-House + Spoked Headframe + Ore Cart!) ====================
    case 'coal_mine':
    case 'iron_mine':
    case 'gold_mine':
    case 'granite_mine': {
      const oreCol =
        type === 'gold_mine' ? '#e8bd30' :
        type === 'iron_mine' ? '#ba5b32' :
        type === 'coal_mine' ? '#202329' : '#b8c0c9';
      const oreHi =
        type === 'gold_mine' ? '#fff2a6' :
        type === 'iron_mine' ? '#e0865a' :
        type === 'coal_mine' ? '#4a525e' : '#e4ebf2';

      drawCompoundTerrace(ctx, 43, 21.5, 'stone');

      // 1. Organic Multi-Faceted Craggy Mountain Rock Outcrop (replaces the old brick box!)
      drawRealisticRockMassif(ctx, -2.8, -2.5, 1.04, type.length * 37);

      // 2. Attached Weathered-Timber & Fieldstone Shaft-House / Sorting Cabin on SE Slope!
      drawBatteredStonePlinth(ctx, 4.8, -6.2, 0, 7.6, 9.8, 2.2, 0.8, '#8c857b', 321);
      drawMonumentalBox(ctx, 4.8, -6.2, 2.2, 7.6, 9.8, 7.2, {
        leftCol: '#9e6b3b', rightCol: '#734b26', style: 'planks', quoins: false, seed: 322,
      });
      drawDetailedGableRoof(ctx, 4.8, -6.2, 9.4, 7.6, 9.8, 5.4, {
        ridgeAxis: 'y', sunCol: '#694322', shadeCol: '#472c15', gableCol: '#9e6b3b', gableStyle: 'plain', texture: 'shingles', overhang: 1.4, seed: 323,
      });
      drawPanedWindow(ctx, 'SW', 4.8, 3.6, 4.8, 2.2, 2.8, 2.4, { glow: true, shutters: false });

      // 3. Braced Timber Pithead Winding Derrick & Spoked Iron Sheave Pulley Wheel!
      const hfL = iso(-6.5, 2.2, 11.5);
      const hfR = iso(1.4, 2.2, 11.2);
      const hfBack = iso(-2.5, -3.5, 13.5);
      const hfTop = iso(-2.5, 2.0, 24.8);
      seg(ctx, hfBack, hfTop, '#452911', 2.8);
      seg(ctx, hfL, hfTop, '#633c19', 3.3);
      seg(ctx, hfR, hfTop, '#543214', 3.3);
      seg(ctx, iso(-4.8, 2.1, 17.5), iso(-0.2, 2.1, 17.5), '#784a20', 2.4);

      // Detailed spoked iron winding wheel + taut steel hoist cable to winding house!
      const whX = hfTop.x;
      const whY = hfTop.y + 3.2;
      ctx.strokeStyle = '#2a3038'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(whX, whY, 5.8, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.1;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(whX - Math.cos(a) * 5.4, whY - Math.sin(a) * 5.4);
        ctx.lineTo(whX + Math.cos(a) * 5.4, whY + Math.sin(a) * 5.4);
        ctx.stroke();
      }
      seg(ctx, { x: whX + 3, y: whY - 3 }, iso(8.2, -1.2, 12.2), '#3d454f', 1.3);
      seg(ctx, { x: whX - 1, y: whY + 4 }, iso(-3.0, 2.5, 11.5), '#3d454f', 1.3);

      // 4. Deep Timber-Shored Mine Adit (Tunnel Entrance) recessed into the Craggy Rock Face!
      poly(
        ctx,
        [iso(-8.4, 5.2, 0), iso(-0.2, 5.2, 0), iso(-0.8, 5.2, 8.8), iso(-7.8, 5.2, 8.8)],
        '#120e0b',
        '#291c10',
        1.0
      );
      // Heavy rough-hewn battered oak adit portal timbers & lagging planks
      seg(ctx, iso(-8.6, 5.4, 0), iso(-7.8, 5.4, 9.2), '#7d4e24', 4.4);
      seg(ctx, iso(0.0, 5.4, 0), iso(-0.8, 5.4, 9.2), '#69401c', 4.4);
      seg(ctx, iso(-8.8, 5.4, 9.2), iso(0.2, 5.4, 9.2), '#96602e', 4.8);
      // Carved Wooden Guild Signboard mounted naturally on the adit crossbeam (no cartoon bullseye!)
      poly(
        ctx,
        [iso(-6.6, 5.6, 9.8), iso(-2.0, 5.6, 9.8), iso(-2.0, 5.6, 12.4), iso(-6.6, 5.6, 12.4)],
        '#523317',
        '#2b1909',
        0.9
      );
      const badgePt = iso(-4.3, 5.7, 11.1);
      ctx.fillStyle = depleted ? '#8c2d2d' : oreCol;
      ctx.strokeStyle = oreHi;
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.arc(badgePt.x, badgePt.y, 3.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // 5. Rusted Steel Narrow-Gauge Rails on Oak Sleepers + Riveted Iron Minecart with Wheels!
      for (let ty = 5.8; ty <= 13.2; ty += 1.5) {
        seg(ctx, iso(-6.8, ty, 0.1), iso(-1.6, ty, 0.1), '#573517', 1.9);
      }
      seg(ctx, iso(-6.0, 5.0, 0.25), iso(-6.0, 13.6, 0.25), '#8c96a1', 2.0);
      seg(ctx, iso(-2.4, 5.0, 0.25), iso(-2.4, 13.6, 0.25), '#8c96a1', 2.0);

      // Flanged iron minecart wheels
      for (const [wx, wy] of [[-6.0, 8.8], [-6.0, 11.6], [-2.4, 8.8], [-2.4, 11.6]]) {
        const wp = iso(wx, wy, 0.9);
        ctx.fillStyle = '#2b3138'; ctx.strokeStyle = '#6c7682'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.arc(wp.x, wp.y, 2.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // Riveted dark-iron minecart tub heaped with faceted mineral chunks!
      drawMonumentalBox(ctx, -6.5, 8.2, 1.3, 4.6, 4.2, 3.2, {
        leftCol: '#4a525c', rightCol: '#323840', topCol: '#202429', style: 'plaster', drawTop: true, eaveShadow: false, quoins: false,
      });
      if (!depleted) {
        for (const [ox, oy, oz, r, c] of [
          [-5.0, 9.6, 4.7, 2.8, oreCol],
          [-3.4, 10.2, 4.9, 3.0, oreCol],
          [-4.2, 11.0, 5.2, 2.6, oreHi],
        ]) {
          const op = iso(ox, oy, oz);
          ctx.fillStyle = c; ctx.strokeStyle = 'rgba(20,18,15,0.6)'; ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(op.x - r, op.y + 1);
          ctx.lineTo(op.x - r * 0.4, op.y - r * 0.9);
          ctx.lineTo(op.x + r * 0.7, op.y - r * 0.7);
          ctx.lineTo(op.x + r, op.y + 1);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
      }

      // 6. Distinct Mine-Specific Realistic Yard Equipment!
      if (type === 'gold_mine') {
        // Sloped Wooden Gold-Washing Water Sluice Trough on Trestles!
        seg(ctx, iso(2.0, 6.2, 0), iso(2.0, 6.2, 3.6), '#5e3919', 2.0);
        seg(ctx, iso(7.5, 8.8, 0), iso(7.5, 8.8, 2.0), '#5e3919', 2.0);
        poly(
          ctx,
          [iso(1.6, 5.6, 3.8), iso(8.2, 8.2, 2.2), iso(8.2, 9.6, 2.2), iso(1.6, 7.0, 3.8)],
          '#3889b8',
          '#5c3919',
          1.2
        );
      } else if (type === 'coal_mine') {
        // Heavy Anthracite Coal Bunker Heap
        const bp = iso(3.8, 7.8, 0);
        ctx.fillStyle = '#1d2026'; ctx.strokeStyle = '#0f1114'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, 7.2, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (type === 'iron_mine') {
        // Brick Ore-Roasting Kiln Stack & Rust-Ochre Hematite Pile
        drawChimneyStack(ctx, 9.5, -5.2, 9.2, 6.8, '#964e38');
        const bp = iso(3.8, 7.8, 0);
        ctx.fillStyle = '#a8512c'; ctx.strokeStyle = '#4f2310'; ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, 6.8, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        // Freshly Split Dressed Granite Blocks beside Quarry-Mine
        drawMonumentalBox(ctx, 2.2, 6.5, 0, 4.2, 3.4, 2.8, {
          leftCol: '#cfd5dc', rightCol: '#9aa1a8', topCol: '#e4eaf0', style: 'stone', drawTop: true, eaveShadow: false,
        });
      }
      break;
    }
  }
}

// =========================================================================
// LIVE ANIMATED OVERLAYS (Lattice Sails, Waterwheels, Buzzsaws, Firelight, Smoke, Standards)
// =========================================================================

function drawBuildingAnimatedOverlay(ctx, type, fInfo, time, active) {
  const wave = Math.sin(time * 4.6) * 3.4;

  if (type === 'headquarters') {
    const p = iso(-3.2, -5.8, 45.2);
    drawImperialBanner(ctx, p.x, p.y, 22, fInfo.color, wave, true);
    // Live flickering sacred flames on the twin marble palace braziers flanking the ceremonial steps!
    for (const [by, ph] of [[0.4, 0], [9.4, 2.3]]) {
      const bp = iso(16.4, by, 4.3);
      const fl = 0.82 + Math.sin(time * 13 + ph) * 0.18;
      const glow = ctx.createRadialGradient(bp.x, bp.y - 2, 0.8, bp.x, bp.y - 2, 9.5);
      glow.addColorStop(0, `rgba(255, 225, 110, ${fl * 0.85})`);
      glow.addColorStop(1, 'rgba(255, 120, 20, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(bp.x, bp.y - 2, 9.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255, 142, 28, ${fl})`;
      ctx.beginPath(); ctx.moveTo(bp.x - 3.2, bp.y); ctx.quadraticCurveTo(bp.x, bp.y - 7.5 - Math.sin(time * 17 + ph) * 1.6, bp.x + 3.2, bp.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff39e';
      ctx.beginPath(); ctx.moveTo(bp.x - 1.5, bp.y); ctx.quadraticCurveTo(bp.x, bp.y - 4.4, bp.x + 1.5, bp.y); ctx.closePath(); ctx.fill();
    }
  } else if (type === 'fortress') {
    const p = iso(-0.5, -1.0, 34.4);
    drawImperialBanner(ctx, p.x, p.y, 19, fInfo.color, wave, true);
  } else if (type === 'watchtower') {
    const p = iso(-0.6, -0.6, 42.6);
    drawImperialBanner(ctx, p.x, p.y, 16, fInfo.color, wave, false);
    // Blazing iron beacon cresset on stone bastion parapet!
    const br = iso(5.2, 5.2, 10.0);
    const fl = 0.82 + Math.sin(time * 13) * 0.18;
    ctx.fillStyle = '#252a30';
    ctx.beginPath(); ctx.arc(br.x, br.y, 3.6, 0, Math.PI); ctx.fill();
    ctx.fillStyle = `rgba(255, 148, 32, ${fl})`;
    ctx.beginPath(); ctx.arc(br.x, br.y - 0.5, 3.2, Math.PI, 0); ctx.fill();
  } else if (type === 'guardhouse') {
    const p = iso(-3.4, -2.5, 28.5);
    drawImperialBanner(ctx, p.x, p.y, 15, fInfo.color, wave, false);
    // Warm watchman's chimney smoke & flickering wall torch beside gate!
    const ch = iso(-7.9, -6.5, 24.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, true, false);
    const tr = iso(11.2, 1.8, 6.2);
    const fl = 0.8 + Math.sin(time * 15) * 0.2;
    ctx.fillStyle = `rgba(255, 162, 42, ${fl})`;
    ctx.beginPath(); ctx.arc(tr.x, tr.y, 2.3, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'barracks') {
    const p = iso(1.2, -0.8, 19.2);
    drawImperialBanner(ctx, p.x, p.y, 14, fInfo.color, wave, false);
  } else if (type === 'mill') {
    const hub = iso(1.5, 5.2, 22.5);
    ctx.save();
    ctx.translate(hub.x, hub.y);
    ctx.rotate(active ? time * 1.55 : 0.42);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.strokeStyle = '#4a2b11';
      ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -44); ctx.stroke();

      ctx.fillStyle = 'rgba(248, 240, 220, 0.94)';
      ctx.strokeStyle = '#75542e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(2.0, -42.0, 11.8, 30.5, 1.5);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      for (let ly = -36; ly <= -16; ly += 5.0) {
        ctx.moveTo(2.0, ly); ctx.lineTo(13.8, ly);
      }
      ctx.moveTo(7.9, -42.0); ctx.lineTo(7.9, -11.5);
      ctx.stroke();
    }
    ctx.fillStyle = '#42250d'; ctx.strokeStyle = '#d9b24c'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (type === 'sawmill') {
    const hub = iso(6.2, -4.5, 6.4);
    const rot = active ? time * 2.5 : 0.35;
    ctx.save();
    ctx.translate(hub.x, hub.y);
    ctx.scale(0.86, 1.0);
    ctx.rotate(rot);
    ctx.strokeStyle = '#573416';
    ctx.lineWidth = 2.2;
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.moveTo(-13.0, 0); ctx.lineTo(13.0, 0); ctx.stroke();
    }
    ctx.strokeStyle = '#38200c';
    ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.arc(0, 0, 11.8, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8f5b2d';
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(0, 0, 11.8, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#3f474f'; ctx.strokeStyle = '#1d2226'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(0, 0, 3.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();

    if (active) {
      ctx.fillStyle = 'rgba(220, 244, 255, 0.80)';
      for (let f = 0; f < 4; f++) {
        const p = (time * 2.4 + f * 0.25) % 1;
        ctx.beginPath();
        ctx.arc(hub.x - 4 + p * 11, hub.y + 10.5 + Math.sin(p * 6) * 1.4, 2.0 - p * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const saw = iso(-4.5, 7.6, 5.8);
    ctx.save();
    ctx.translate(saw.x, saw.y);
    ctx.beginPath();
    ctx.rect(-10, -10, 20, 10.2);
    ctx.clip();
    ctx.rotate(active ? -time * 7.5 : 0.2);
    ctx.fillStyle = '#dce5ee';
    ctx.strokeStyle = '#3f4a56';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let t = 0; t < 14; t++) {
      const a0 = (t / 14) * Math.PI * 2;
      const a1 = ((t + 0.5) / 14) * Math.PI * 2;
      if (t === 0) ctx.moveTo(Math.cos(a0) * 7.2, Math.sin(a0) * 7.2);
      else ctx.lineTo(Math.cos(a0) * 7.2, Math.sin(a0) * 7.2);
      ctx.lineTo(Math.cos(a1) * 5.4, Math.sin(a1) * 5.4);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // Spraying golden sawdust chips while sawing planks!
    if (active) {
      for (let d = 0; d < 6; d++) {
        const p = (time * 2.1 + d * 0.17) % 1;
        ctx.fillStyle = `rgba(242, 204, 114, ${1 - p})`;
        ctx.beginPath();
        ctx.arc(saw.x + 2 + p * 13 + Math.sin(d * 3.1) * 2, saw.y - 3 - Math.sin(p * Math.PI) * 9 + p * 6, 1.5 - p * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (type === 'bakery') {
    const ov = iso(8.3, 4.1, 2.0);
    const fl = active ? 0.85 + Math.sin(time * 14) * 0.15 : 0;
    ctx.fillStyle = active ? `rgba(255, 145, 28, ${fl})` : '#211914';
    ctx.beginPath(); ctx.arc(ov.x, ov.y, 6.2, Math.PI, 0); ctx.closePath(); ctx.fill();
    if (active) {
      ctx.fillStyle = '#fff094';
      ctx.beginPath(); ctx.arc(ov.x, ov.y - 0.6, 3.0, Math.PI, 0); ctx.fill();
      // Animated wooden baker's peel sliding loaves in and out of the brick oven!
      const slide = Math.sin(time * 2.2) * 4.5;
      ctx.strokeStyle = '#75461d';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(ov.x + 3 + slide, ov.y + 1); ctx.lineTo(ov.x + 14 + slide, ov.y + 5.5); ctx.stroke();
    }
    const ch = iso(-8.2, -5.7, 25.0);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
  } else if (type === 'smelter') {
    const fu = iso(-2.5, 5.5, 2.0);
    const fl = active ? 0.85 + Math.sin(time * 16) * 0.15 : 0;
    ctx.fillStyle = active ? `rgba(255, 92, 18, ${fl})` : '#1e1916';
    ctx.beginPath(); ctx.arc(fu.x, fu.y, 8.4, Math.PI, 0); ctx.closePath(); ctx.fill();
    if (active) {
      ctx.fillStyle = '#ffe875';
      ctx.beginPath(); ctx.arc(fu.x, fu.y - 0.6, 4.4, Math.PI, 0); ctx.fill();
      // Popping molten furnace sparks!
      drawAnvilSparks(ctx, fu.x, fu.y - 2, time, 6, '#ff9824', '#fff299');
    }
    const ch = iso(-7.5, -5.5, 28.2);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, true);
  } else if (type === 'brewery') {
    const ch = iso(-7.5, -5.9, 26.2);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
    if (active) {
      // Rising steam puffs above the copper brew-kettle dome!
      const kt = iso(-11.5, -1.5, 13.5);
      for (let i = 0; i < 3; i++) {
        const p = (time * 0.9 + i / 3) % 1;
        ctx.fillStyle = `rgba(245, 248, 252, ${Math.sin(p * Math.PI) * 0.55})`;
        ctx.beginPath(); ctx.arc(kt.x + Math.sin(p * 5 + i) * 3, kt.y - p * 18, 2.5 + p * 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (type === 'slaughterhouse') {
    const ch = iso(5.6, -5.8, 24.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
  } else if (type === 'armory') {
    const ch = iso(1.8, -5.9, 26.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, true);
    if (active) {
      // Bright rhythmic forging hammer sparks bursting off the veranda anvil!
      const anv = iso(7.4, -0.8, 4.0);
      drawAnvilSparks(ctx, anv.x, anv.y, time * 1.15, 7, '#ffae2b', '#fff8ba');
    }
  } else if (type === 'metalworks') {
    const ch = iso(-7.2, -5.2, 25.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, true);
    // Sandstone grindstone wheel (spins rapidly when crafting ordered tools!)
    const gr = iso(8.1, 3.5, 3.6);
    ctx.save();
    ctx.translate(gr.x, gr.y);
    ctx.rotate(active ? time * 7.2 : 0.3);
    ctx.fillStyle = '#c4ba9e';
    ctx.strokeStyle = '#5c5340';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#7a6f58';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(-4.8, 0); ctx.lineTo(4.8, 0); ctx.moveTo(0, -4.8); ctx.lineTo(0, 4.8); ctx.stroke();
    ctx.restore();
    if (active) {
      // Bright sparks off both anvil & spinning grindstone!
      const anv = iso(7.6, -1.8, 4.0);
      drawAnvilSparks(ctx, anv.x, anv.y, time * 1.25, 6, '#ffbb38', '#fff8c4');
      drawAnvilSparks(ctx, gr.x + 2, gr.y - 3, time * 1.8 + 0.5, 4, '#ffd75e', '#ffffff');
    }
  } else if (type === 'mint') {
    const ch = iso(5.5, -4.9, 24.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
    if (active) {
      // Shimmering gold coin sparkles over the treasury dome!
      const dm = iso(-1.0, -1.0, 22.0);
      for (let i = 0; i < 4; i++) {
        const p = (time * 1.3 + i * 0.25) % 1;
        const a = Math.sin(p * Math.PI);
        const gx = dm.x + Math.cos(i * 1.8 + time) * 14;
        const gy = dm.y + Math.sin(i * 2.1) * 7 - p * 8;
        ctx.fillStyle = `rgba(255, 240, 120, ${a})`;
        ctx.beginPath(); ctx.arc(gx, gy, 1.8 * a + 0.6, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (type === 'well') {
    // Live bobbing water bucket & concentric ripples when drawing fresh water!
    const wt = iso(-0.8, 1.2, 4.4);
    const crank = iso(3.8, 1.2, 11.4);
    const lift = active ? (0.5 + 0.5 * Math.sin(time * 2.1)) * 3.8 : 0;
    if (active) {
      const rip = (time * 0.9) % 1;
      ctx.strokeStyle = `rgba(220, 248, 255, ${(1 - rip) * 0.72})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(wt.x, wt.y, 4 + rip * 9, 2 + rip * 4.5, 0, 0, Math.PI * 2); ctx.stroke();
      // Turning handle crank
      const cAng = time * 4.2;
      ctx.strokeStyle = '#3b2410';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(crank.x, crank.y); ctx.lineTo(crank.x + Math.cos(cAng) * 4.5, crank.y + Math.sin(cAng) * 4.5); ctx.stroke();
    }
    const bk = iso(-0.8, 1.2, 5.2 + lift);
    ctx.fillStyle = '#875425';
    ctx.strokeStyle = '#3b220d';
    ctx.lineWidth = 0.85;
    ctx.fillRect(bk.x - 2.6, bk.y - 3.5, 5.2, 4.4);
    ctx.strokeRect(bk.x - 2.6, bk.y - 3.5, 5.2, 4.4);
  } else if (type === 'quarry' && active) {
    // Hoisting crane block motion & chiseling stone dust puffs!
    const jibTip = iso(12.8, 4.2, 16.8);
    const sway = Math.sin(time * 1.9) * 2.2;
    ctx.strokeStyle = '#f2e8cc';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(jibTip.x, jibTip.y); ctx.lineTo(jibTip.x + sway, jibTip.y + 18 + Math.sin(time * 2.4) * 3.5); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const p = (time * 1.2 + i * 0.33) % 1;
      const st = iso(6.5, 4.0, 2.5);
      ctx.fillStyle = `rgba(225, 228, 232, ${(1 - p) * 0.55})`;
      ctx.beginPath(); ctx.arc(st.x + p * 8 - 4, st.y - p * 9, 2 + p * 3.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === 'storehouse' && active) {
    // Gentle loading hoist pulley motion!
    const top = iso(12.5, -2.5, 18.2);
    const drop = 14 + Math.sin(time * 1.4) * 4.5;
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(top.x, top.y + drop); ctx.stroke();
  } else if (type === 'pigfarm') {
    // Lively animated piglets trotting/foraging in the paddock!
    const pigs = [
      { bx: 6.2, by: 2.5, r: 1.6, spd: 1.4, ph: 0 },
      { bx: 10.6, by: 4.5, r: 1.4, spd: -1.1, ph: 2.1 },
    ];
    for (const pg of pigs) {
      const t = active ? time * pg.spd + pg.ph : pg.ph;
      const px = pg.bx + Math.cos(t) * pg.r;
      const py = pg.by + Math.sin(t) * pg.r * 0.7;
      const dir = -Math.sin(t) * Math.sign(pg.spd) >= 0 ? 1 : -1;
      const bob = active ? Math.abs(Math.sin(t * 4)) * 1.2 : 0;
      const pp = iso(px, py, 0);
      ctx.save();
      ctx.translate(pp.x, pp.y - bob);
      ctx.scale(dir * 1.05, 1.05);
      ctx.fillStyle = '#f5aeb6'; ctx.strokeStyle = '#6b2f38'; ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.ellipse(0, -2.8, 4.4, 2.9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(3.8, -2.6, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  } else if (type === 'donkeyfarm') {
    // 3 lively animated grazing & trotting pack donkeys inside the paddock!
    const donkeys = [
      { bx: 6.4, by: 1.8, rx: 2.0, ry: 1.4, spd: 0.95, ph: 0.2 },
      { bx: 11.0, by: 5.8, rx: 1.7, ry: 1.2, spd: -0.85, ph: 2.4 },
      { bx: 10.4, by: -0.6, rx: 1.4, ry: 1.0, spd: 0.75, ph: 4.1 },
    ];
    for (const dk of donkeys) {
      const t = active ? time * dk.spd + dk.ph : dk.ph;
      const dx = dk.bx + Math.cos(t) * dk.rx;
      const dy = dk.by + Math.sin(t) * dk.ry;
      const dir = -Math.sin(t) * Math.sign(dk.spd) >= 0 ? 1 : -1;
      const bob = active ? Math.abs(Math.sin(t * 5)) * 1.4 : 0;
      const nod = Math.sin(time * 2.2 + dk.ph) * 1.2;
      const dp = iso(dx, dy, 0);
      ctx.save();
      ctx.translate(dp.x, dp.y);
      ctx.fillStyle = 'rgba(20, 14, 8, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 0.8, 6.2, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.scale(dir, 1);
      // Legs
      const str = active ? Math.sin(t * 5) * 2.0 : 0;
      ctx.strokeStyle = '#574a3e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3.5, -4); ctx.lineTo(-3.5 - str, 1.0);
      ctx.moveTo(3.2, -4); ctx.lineTo(3.2 + str, 1.0);
      ctx.stroke();
      // Donkey body + long ears + pale muzzle!
      ctx.fillStyle = '#9c8a78'; ctx.strokeStyle = '#3d332a'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.ellipse(0, -5.8 - bob, 5.8, 3.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(5.8, -8.5 - bob + nod, 2.8, 2.0, 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e3d5c3';
      ctx.beginPath(); ctx.ellipse(7.6, -7.8 - bob + nod, 1.4, 1.1, 0.2, 0, Math.PI * 2); ctx.fill();
      // Long donkey ears
      ctx.strokeStyle = '#756657'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(4.6, -10.0 - bob + nod); ctx.lineTo(3.2, -14.2 - bob + nod);
      ctx.moveTo(5.8, -10.2 - bob + nod); ctx.lineTo(6.0, -14.4 - bob + nod);
      ctx.stroke();
      ctx.restore();
    }
  } else if (type === 'woodcutter') {
    const ch = iso(-7.2, -5.2, 21.5);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
  } else if (type === 'hunter') {
    const ch = iso(-8.5, -6.5, 20.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
  } else if (type === 'barbecue') {
    const ch = iso(-8.6, -6.5, 20.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
    if (active) {
      // Sizzling grill flames & warm rising barbecue smoke over the firepit!
      const fp = iso(2.5, 5.9, 4.8);
      const flick = Math.sin(time * 9.5) * 2.2;
      const glow = ctx.createRadialGradient(fp.x, fp.y, 1, fp.x, fp.y, 13 + flick * 0.4);
      glow.addColorStop(0, 'rgba(255, 215, 95, 0.85)');
      glow.addColorStop(0.55, 'rgba(245, 110, 28, 0.42)');
      glow.addColorStop(1, 'rgba(245, 110, 28, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(fp.x, fp.y, 13 + flick * 0.4, 0, Math.PI * 2); ctx.fill();

      for (let f = -1; f <= 1; f++) {
        const fh = 5.5 + Math.sin(time * 11 + f * 2.1) * 2.4;
        ctx.fillStyle = f === 0 ? '#ffe066' : '#ff7b24';
        ctx.beginPath();
        ctx.moveTo(fp.x + f * 3.8 - 2.2, fp.y + 1);
        ctx.quadraticCurveTo(fp.x + f * 3.8, fp.y - fh, fp.x + f * 3.8 + 2.2, fp.y + 1);
        ctx.closePath();
        ctx.fill();
      }
      drawRichSmokePlume(ctx, fp.x, fp.y - 6, time + 0.35, true, false);
    }
  } else if (type === 'farm') {
    const ch = iso(-11.2, 7.3, 19.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
  } else if (type === 'house') {
    const ch = iso(-7.0, -5.0, 20.6);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
  } else if (type === 'school') {
    const ch = iso(-8.0, -5.6, 23.8);
    drawRichSmokePlume(ctx, ch.x, ch.y, time, active, false);
    // Gleaming brass schoolbell swinging gently in the ridge belfry while teaching!
    const bp = iso(-2.6, -2.1, 24.4);
    const swing = active ? Math.sin(time * 5.2) * 0.38 : 0;
    ctx.save();
    ctx.translate(bp.x, bp.y);
    ctx.rotate(swing);
    ctx.fillStyle = '#f2c744';
    ctx.strokeStyle = '#6e4c08';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-2.2, 0); ctx.lineTo(2.2, 0); ctx.lineTo(3.2, 4.2); ctx.lineTo(-3.2, 4.2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (type.endsWith('_mine') && active) {
    // Actively spinning spoked iron pithead winding wheel!
    const hfTop = iso(-2.5, 2.0, 24.8);
    const whX = hfTop.x;
    const whY = hfTop.y + 3.2;
    ctx.save();
    ctx.translate(whX, whY);
    ctx.rotate(time * 2.8);
    ctx.strokeStyle = '#d4dde6';
    ctx.lineWidth = 1.35;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * 5.2, -Math.sin(a) * 5.2);
      ctx.lineTo(Math.cos(a) * 5.2, Math.sin(a) * 5.2);
      ctx.stroke();
    }
    ctx.restore();

    // Warm flickering miner's lantern hanging from the rough-hewn oak adit lintel!
    const lp = iso(-4.3, 5.4, 8.2);
    const glow = ctx.createRadialGradient(lp.x, lp.y, 0.6, lp.x, lp.y, 12.5);
    glow.addColorStop(0, 'rgba(255, 236, 145, 0.95)');
    glow.addColorStop(1, 'rgba(255, 155, 35, 0.0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lp.x, lp.y, 12.5, 0, Math.PI * 2); ctx.fill();
    if (type === 'iron_mine') {
      const ch = iso(10.8, -3.9, 16.0);
      drawRichSmokePlume(ctx, ch.x, ch.y, time, active, true);
    }
  }
}

function drawAnvilSparks(ctx, cx, cy, time, count, col1, col2) {
  const burst = (time * 1.4) % 1;
  if (burst > 0.72) return;
  const p = burst / 0.72;
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI * 0.85 + (i / (count - 1)) * Math.PI * 0.75 + Math.sin(i * 4.3) * 0.15;
    const dist = (5 + (i % 3) * 4.5) * p;
    const sx = cx + Math.cos(ang) * dist;
    const sy = cy + Math.sin(ang) * dist + p * p * 7.5;
    ctx.fillStyle = i % 2 === 0 ? col2 : col1;
    ctx.globalAlpha = Math.max(0, 1 - p);
    ctx.beginPath(); ctx.arc(sx, sy, 1.5 - p * 0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawImperialBanner(ctx, x, y, h, color, wave, grand = false) {
  ctx.strokeStyle = '#472a11';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();

  const len = grand ? 22 : 17.5;
  const bh = grand ? 12.0 : 9.5;
  const g = ctx.createLinearGradient(x, y - h, x + len, y - h + bh);
  g.addColorStop(0, shadePainterly(color, 18));
  g.addColorStop(0.6, color);
  g.addColorStop(1, shadePainterly(color, -22));

  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(25, 16, 10, 0.45)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + len * 0.5, y - h + wave * 0.5, x + len, y - h + 2.8 + wave);
  ctx.lineTo(x + len * 0.78, y - h + bh * 0.55 + wave * 0.8);
  ctx.lineTo(x + len, y - h + bh + wave * 0.6);
  ctx.quadraticCurveTo(x + len * 0.5, y - h + bh - 1 + wave * 0.3, x, y - h + bh);
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#ebd065'; ctx.strokeStyle = '#6e4c08'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.arc(x, y - h - 1.2, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function drawRichSmokePlume(ctx, cx, cy, time, active, dark) {
  if (!active) return;
  for (let i = 0; i < 4; i++) {
    const p = (time * 0.62 + i / 4) % 1;
    const alpha = Math.sin(p * Math.PI) * 0.58;
    ctx.fillStyle = dark
      ? `rgba(74, 70, 66, ${alpha})`
      : `rgba(244, 240, 232, ${alpha})`;
    ctx.beginPath();
    ctx.arc(cx + p * 16 + Math.sin(p * 6 + i) * 2.8, cy - p * 30, 3.8 + p * 8.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// =========================================================================
// GRAND 3D MULTI-STAGE ROMAN CONSTRUCTION SCAFFOLDING
// =========================================================================

export function drawMonumentalConstruction(ctx, bld, def, fInfo) {
  const s = def.size === SITE_TYPE.LARGE ? 12.0 : def.size === SITE_TYPE.MEDIUM ? 9.5 : 7.5;
  const p = bld.buildProgress;

  drawCompoundTerrace(ctx, s * 3.8, s * 1.9, 'mud');

  const x0 = -s;
  const y0 = -s;
  const w = s * 2;
  const d = s * 2;
  const maxH = def.size === SITE_TYPE.LARGE ? 14.0 : 11.0;
  const curH = 3.2 + p * maxH;

  if (p > 0.08) {
    const wallH = Math.min(maxH * 0.92, (p - 0.08) * maxH * 1.15);
    drawMonumentalBox(ctx, x0, y0, 0, w, d, wallH, {
      leftCol: '#e6dac2',
      rightCol: '#bfb299',
      topCol: '#cec1a7',
      style: p < 0.35 ? 'stone' : 'fachwerk',
      plinth: true,
      drawTop: p < 0.72,
      eaveShadow: false,
      seed: bld.id,
    });
  }

  if (p > 0.62) {
    const roofT = Math.min(1, (p - 0.62) / 0.38);
    const rH = 8.0 * roofT;
    const zTop = maxH * 0.92;
    const ym = 0;
    for (let rx = x0; rx <= x0 + w; rx += w / 4) {
      seg(ctx, iso(rx, y0 + d, zTop), iso(rx, ym, zTop + rH), '#855225', 2.4);
      seg(ctx, iso(rx, y0, zTop), iso(rx, ym, zTop + rH), '#633c1a', 2.2);
    }
    seg(ctx, iso(x0 - 0.8, ym, zTop + rH), iso(x0 + w + 0.8, ym, zTop + rH), '#9c6330', 2.8);
  }

  const scafH = Math.max(6.0, curH + 1.6);
  for (const px of [x0 - 0.9, 0, x0 + w + 0.9]) {
    seg(ctx, iso(px, y0 + d + 1.0, 0), iso(px, y0 + d + 1.0, scafH), '#855326', 2.5);
  }
  for (const py of [y0 - 0.9, 0]) {
    seg(ctx, iso(x0 + w + 1.0, py, 0), iso(x0 + w + 1.0, py, scafH), '#69401c', 2.4);
  }
  for (const lvl of [0.42, 0.82]) {
    const lz = scafH * lvl;
    seg(ctx, iso(x0 - 1.1, y0 + d + 1.0, lz), iso(x0 + w + 1.1, y0 + d + 1.0, lz), '#c99b60', 3.0);
    seg(ctx, iso(x0 + w + 1.0, y0 + d + 1.0, lz), iso(x0 + w + 1.0, y0 - 1.1, lz), '#a37a45', 2.8);
  }

  drawWoodenCrate(ctx, x0 + 1, y0 + d + 2.4, 0, 2.5);

  const topPt = iso(0, 0, scafH + 5.2);
  ctx.fillStyle = 'rgba(20, 15, 10, 0.84)';
  ctx.beginPath(); ctx.roundRect(topPt.x - 24, topPt.y - 4.5, 48, 8, 3.5); ctx.fill();
  ctx.fillStyle = fInfo.light;
  ctx.beginPath(); ctx.roundRect(topPt.x - 22.5, topPt.y - 3.0, 45 * Math.max(0.06, p), 5, 2.5); ctx.fill();
}

// =========================================================================
// HIGH-DPI 2× CACHED SPRITE SHEET ENGINE (780x720 Internal Resolution!)
// =========================================================================

const staticSpriteCache = new Map();
const SPRITE_W = 390;
const SPRITE_H = 360;
const SPRITE_ORIGIN_X = 204;
const SPRITE_ORIGIN_Y = 268;
const SPRITE_SCALE = 2;

function getCachedBuildingSprite(type, faction, depleted) {
  const key = `${type}_${faction}_${depleted ? 1 : 0}_v12`;
  if (staticSpriteCache.has(key)) return staticSpriteCache.get(key);
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W * SPRITE_SCALE;
  canvas.height = SPRITE_H * SPRITE_SCALE;
  const ctx = canvas.getContext('2d');
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  ctx.translate(SPRITE_ORIGIN_X, SPRITE_ORIGIN_Y);

  drawStaticBuilding(ctx, type, FACTION_INFO[faction], depleted);
  staticSpriteCache.set(key, canvas);
  return canvas;
}

export function drawIsometricBuilding(ctx, type, faction, time = 0, active = true, depleted = false) {
  if (drawPngBuilding(ctx, type, faction, time, active)) {
    return;
  }
  const sprite = getCachedBuildingSprite(type, faction, depleted);
  if (sprite) {
    ctx.drawImage(sprite, -SPRITE_ORIGIN_X, -SPRITE_ORIGIN_Y, SPRITE_W, SPRITE_H);
  } else {
    drawStaticBuilding(ctx, type, FACTION_INFO[faction], depleted);
  }
  drawBuildingAnimatedOverlay(ctx, type, FACTION_INFO[faction], time, active);
}

const thumbCache = new Map();
onBuildingSpritesUpdated(() => thumbCache.clear());

export function getIsometricBuildingThumbUrl(type, faction = FACTION.PLAYER) {
  const key = `${type}_${faction}_v15`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  if (typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  canvas.width = 220;
  canvas.height = 156;
  const ctx = canvas.getContext('2d');

  const def = BUILDING_DEFS[type];
  const grad = ctx.createLinearGradient(0, 0, 0, 156);
  if (def.size === SITE_TYPE.MINE) {
    grad.addColorStop(0, '#505963');
    grad.addColorStop(0.45, '#827b72');
    grad.addColorStop(1, '#575148');
  } else {
    grad.addColorStop(0, '#75a668');
    grad.addColorStop(0.5, '#68994d');
    grad.addColorStop(1, '#476e33');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 220, 156);

  const rad = ctx.createRadialGradient(110, 68, 10, 110, 78, 108);
  rad.addColorStop(0, 'rgba(255, 248, 212, 0.28)');
  rad.addColorStop(1, 'rgba(14, 11, 7, 0.36)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 220, 156);

  if (!drawPngBuildingThumb(ctx, type, 220, 156)) {
    ctx.save();
    const isTall = ['headquarters', 'fortress', 'watchtower', 'mill'].includes(type);
    const scale = isTall
      ? 0.72
      : def.size === SITE_TYPE.LARGE
      ? 0.80
      : def.size === SITE_TYPE.MEDIUM
      ? 0.88
      : 0.96;
    ctx.translate(116, isTall ? 132 : 126);
    ctx.scale(scale, scale);
    drawIsometricBuilding(ctx, type, faction, 0.35, true, false);
    ctx.restore();
  }

  const url = canvas.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}
