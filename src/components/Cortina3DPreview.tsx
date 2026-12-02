import React, { useMemo, useState } from 'react';
import { Eye, Layers, RotateCw } from 'lucide-react';
import type {
  CurtainSegment,
  CurtainShape,
  GlassCurtainConfig,
  GlassCurtainLateralSide,
  GlassCurtainStackingPoint,
} from '../types/forza';
import {
  buildGlassCurtainConfigFromShapeSegments,
  computeGlassCurtainOpenCounts,
  formatEstimatedSheetDimensions,
  formatMeters,
  resolveGlassCurtainSummary,
} from '../utils/calculations';

export interface Cortina3DPreviewProps {
  config?: GlassCurtainConfig | null;
  shape?: CurtainShape;
  segments?: CurtainSegment[];
  heightMeters?: number;
  lateralSide?: GlassCurtainLateralSide;
  stackingPoint?: GlassCurtainStackingPoint;
  colorName?: string;
  compact?: boolean;
  interactive?: boolean;
  className?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Pt2 {
  x: number;
  y: number;
}

interface Quad3D {
  id: string;
  pts: Vec3[];
  depth: number;
  fill: string;
  fillOpacity?: number;
  stroke: string;
  strokeWidth?: number;
  kind:
    | 'slab'
    | 'jamb'
    | 'rail'
    | 'glass-closed'
    | 'glass-open'
    | 'glass-edge'
    | 'shoe'
    | 'glare'
    | 'hardware';
}

function getFinishPalette(colorName?: string): {
  railTop: string;
  railSide: string;
  railStroke: string;
  shoeFill: string;
  shoeStroke: string;
  label: string;
} {
  const norm = (colorName || '').toLowerCase();
  if (norm.includes('preto') || norm.includes('black')) {
    return {
      railTop: '#334155',
      railSide: '#1E293B',
      railStroke: '#0F172A',
      shoeFill: '#1E293B',
      shoeStroke: '#0F172A',
      label: colorName || 'Preto Fosco',
    };
  }
  if (norm.includes('branco') || norm.includes('white')) {
    return {
      railTop: '#FFFFFF',
      railSide: '#E2E8F0',
      railStroke: '#94A3B8',
      shoeFill: '#F1F5F9',
      shoeStroke: '#94A3B8',
      label: colorName || 'Branco',
    };
  }
  if (norm.includes('bronze') || norm.includes('marrom')) {
    return {
      railTop: '#785642',
      railSide: '#543A2C',
      railStroke: '#3B281E',
      shoeFill: '#6B4C3B',
      shoeStroke: '#4A3327',
      label: colorName || 'Bronze',
    };
  }
  if (norm.includes('champagne')) {
    return {
      railTop: '#D4C5A9',
      railSide: '#B5A382',
      railStroke: '#8C7A5B',
      shoeFill: '#C5B393',
      shoeStroke: '#8C7A5B',
      label: colorName || 'Champagne',
    };
  }
  return {
    railTop: '#E2E8F0',
    railSide: '#94A3B8',
    railStroke: '#64748B',
    shoeFill: '#CBD5E1',
    shoeStroke: '#64748B',
    label: colorName || 'Alumínio Natural',
  };
}

function createProjector(params: {
  layout: GlassCurtainConfig['layout'];
  lateralSide: GlassCurtainConfig['lateralSide'];
  stackingPoint: GlassCurtainConfig['stackingPoint'];
  frontW: number;
  depthW: number;
  heightH: number;
}) {
  const { layout, lateralSide, stackingPoint, frontW, depthW, heightH } = params;
  const maxDim = Math.max(frontW, depthW, heightH, 2.2);

  let camPos: Vec3;
  let target: Vec3;

  if (layout === 'straight') {
    // Broad three-quarter architectural 3D perspective matching the reference diagram
    const camDistY = Math.max(2.75, frontW * 1.05);
    if (stackingPoint === 'right') {
      camPos = {
        x: frontW + 0.55,
        y: -camDistY,
        z: heightH * 0.62 + 0.18,
      };
      target = {
        x: frontW * 0.46,
        y: 0.15,
        z: heightH * 0.49,
      };
    } else {
      camPos = {
        x: -0.55,
        y: -camDistY,
        z: heightH * 0.62 + 0.18,
      };
      target = {
        x: frontW * 0.54,
        y: 0.15,
        z: heightH * 0.49,
      };
    }
  } else if (layout === 'l_shape') {
    const camX =
      lateralSide === 'left' ? frontW * 0.86 + 0.9 : frontW * 0.14 - 0.9;
    const lookX = lateralSide === 'left' ? frontW * 0.42 : frontW * 0.58;
    camPos = {
      x: camX,
      y: -maxDim * 1.25 - 1.35,
      z: heightH * 1.42 + 0.55,
    };
    target = {
      x: lookX,
      y: depthW * 0.45,
      z: heightH * 0.46,
    };
  } else {
    camPos = {
      x: frontW * 0.5,
      y: -maxDim * 1.25 - 1.35,
      z: heightH * 1.48 + 0.55,
    };
    target = {
      x: frontW * 0.5,
      y: depthW * 0.45,
      z: heightH * 0.46,
    };
  }

  const sub = (a: Vec3, b: Vec3): Vec3 => ({
    x: a.x - b.x,
    y: a.y - b.y,
    z: a.z - b.z,
  });
  const norm = (v: Vec3): Vec3 => {
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / len, y: v.y / len, z: v.z / len };
  };
  const cross = (a: Vec3, b: Vec3): Vec3 => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  });
  const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

  const forward = norm(sub(target, camPos));
  const worldUp: Vec3 = { x: 0, y: 0, z: 1 };
  const right = norm(cross(forward, worldUp));
  const up = norm(cross(right, forward));
  const focal = layout === 'straight' ? 1.95 : 1.85;

  return (p: Vec3): { x: number; y: number; depth: number } => {
    const rel = sub(p, camPos);
    const cz = Math.max(0.4, dot(rel, forward));
    const cx = dot(rel, right);
    const cy = dot(rel, up);
    return {
      x: (cx / cz) * focal,
      y: -(cy / cz) * focal,
      depth: cz,
    };
  };
}

export const Cortina3DPreview: React.FC<Cortina3DPreviewProps> = ({
  config,
  shape,
  segments,
  heightMeters,
  lateralSide,
  stackingPoint,
  colorName = 'Alumínio Natural',
  compact = false,
  interactive = true,
  className = '',
}) => {
  const [isOpenView, setIsOpenView] = useState(true);

  const resolvedConfig: GlassCurtainConfig = useMemo(() => {
    if (config) return config;
    return buildGlassCurtainConfigFromShapeSegments({
      shape: shape ?? 'reta',
      segments: segments ?? [{ label: 'Frontal', widthMeters: 3.0, glassCount: 5 }],
      heightMeters: heightMeters ?? 2.2,
      lateralSide,
      stackingPoint,
    });
  }, [config, shape, segments, heightMeters, lateralSide, stackingPoint]);

  const summary = useMemo(
    () => resolveGlassCurtainSummary(resolvedConfig),
    [resolvedConfig]
  );
  const palette = useMemo(() => getFinishPalette(colorName), [colorName]);

  const scene = useMemo(() => {
    const frontRaw = Math.max(0.6, resolvedConfig.frontWidthMeters || 1);
    const leftRaw =
      resolvedConfig.layout === 'u_shape' ||
      (resolvedConfig.layout === 'l_shape' && resolvedConfig.lateralSide === 'left')
        ? Math.max(0.6, resolvedConfig.leftWidthMeters || 1)
        : 0;
    const rightRaw =
      resolvedConfig.layout === 'u_shape' ||
      (resolvedConfig.layout === 'l_shape' && resolvedConfig.lateralSide === 'right')
        ? Math.max(0.6, resolvedConfig.rightWidthMeters || 1)
        : 0;
    const heightRaw = Math.max(0.8, Math.min(4.2, resolvedConfig.heightMeters || 2.2));

    const frontW = Math.min(5.8, Math.max(1.8, frontRaw));
    const leftW = leftRaw > 0 ? Math.min(4.2, Math.max(1.1, leftRaw)) : 0;
    const rightW = rightRaw > 0 ? Math.min(4.2, Math.max(1.1, rightRaw)) : 0;
    const depthW = Math.max(leftW, rightW, 1.15);
    const H = Math.min(2.9, Math.max(1.45, heightRaw));

    const project = createProjector({
      layout: resolvedConfig.layout,
      lateralSide: resolvedConfig.lateralSide,
      stackingPoint: resolvedConfig.stackingPoint,
      frontW,
      depthW,
      heightH: H,
    });

    const quads: Quad3D[] = [];
    const avgDepth = (pts: Vec3[]) =>
      pts.reduce((sum, p) => sum + project(p).depth, 0) / pts.length;

    const pushQuad = (
      id: string,
      pts: Vec3[],
      opts: Omit<Quad3D, 'id' | 'pts' | 'depth'>
    ) => {
      quads.push({
        id,
        pts,
        depth: avgDepth(pts),
        ...opts,
      });
    };

    // Subtle balcony slab only for L / U layouts (straight uses clean studio floor shadow & wall jambs)
    if (resolvedConfig.layout !== 'straight') {
      const slabD = Math.max(depthW, 1.3);
      pushQuad(
        'balcony-floor',
        [
          { x: -0.16, y: -0.16, z: -0.02 },
          { x: frontW + 0.16, y: -0.16, z: -0.02 },
          { x: frontW + 0.16, y: slabD + 0.12, z: -0.02 },
          { x: -0.16, y: slabD + 0.12, z: -0.02 },
        ],
        {
          fill: '#E2E8F0',
          fillOpacity: 0.65,
          stroke: '#CBD5E1',
          strokeWidth: 0.9,
          kind: 'slab',
        }
      );
      pushQuad(
        'balcony-fascia',
        [
          { x: -0.16, y: -0.16, z: -0.2 },
          { x: frontW + 0.16, y: -0.16, z: -0.2 },
          { x: frontW + 0.16, y: -0.16, z: -0.02 },
          { x: -0.16, y: -0.16, z: -0.02 },
        ],
        {
          fill: '#CBD5E1',
          fillOpacity: 0.85,
          stroke: '#94A3B8',
          strokeWidth: 0.8,
          kind: 'slab',
        }
      );
    }

    const dist = computeGlassCurtainOpenCounts(resolvedConfig, isOpenView);
    const railH = 0.085;
    const railD = 0.075;
    const shoeH = 0.078;

    interface SegmentGeom {
      key: 'left' | 'front' | 'right';
      label: string;
      realWidth: number;
      sheetCount: number;
      start: Vec3;
      end: Vec3;
      tangent: Vec3;
      inward: Vec3;
      length: number;
      openStart: number;
      openEnd: number;
    }

    const segGeoms: SegmentGeom[] = [];

    if (leftW > 0) {
      segGeoms.push({
        key: 'left',
        label: 'Lateral Esquerda',
        realWidth: leftRaw,
        sheetCount: Math.max(1, Math.round(resolvedConfig.leftSheetCount || 1)),
        start: { x: 0, y: leftW, z: 0 },
        end: { x: 0, y: 0, z: 0 },
        tangent: { x: 0, y: -1, z: 0 },
        inward: { x: 1, y: 0, z: 0 },
        length: leftW,
        openStart: dist.leftSideOpen,
        openEnd: 0,
      });
    }

    segGeoms.push({
      key: 'front',
      label: 'Frontal',
      realWidth: frontRaw,
      sheetCount: Math.max(1, Math.round(resolvedConfig.frontSheetCount || 1)),
      start: { x: 0, y: 0, z: 0 },
      end: { x: frontW, y: 0, z: 0 },
      tangent: { x: 1, y: 0, z: 0 },
      inward: { x: 0, y: 1, z: 0 },
      length: frontW,
      openStart: dist.frontLeftOpen,
      openEnd: dist.frontRightOpen,
    });

    if (rightW > 0) {
      segGeoms.push({
        key: 'right',
        label: 'Lateral Direita',
        realWidth: rightRaw,
        sheetCount: Math.max(1, Math.round(resolvedConfig.rightSheetCount || 1)),
        start: { x: frontW, y: 0, z: 0 },
        end: { x: frontW, y: rightW, z: 0 },
        tangent: { x: 0, y: 1, z: 0 },
        inward: { x: -1, y: 0, z: 0 },
        length: rightW,
        openStart: 0,
        openEnd: dist.rightSideOpen,
      });
    }

    const addPoint = (a: Vec3, b: Vec3, scale = 1): Vec3 => ({
      x: a.x + b.x * scale,
      y: a.y + b.y * scale,
      z: a.z + b.z * scale,
    });

    const addWallJamb = (pos: Vec3, tangent: Vec3, inward: Vec3, tag: string) => {
      const jambW = 0.055;
      const halfD = railD * 0.6;
      const o0 = addPoint(pos, inward, -halfD);
      const o1 = addPoint(o0, tangent, jambW);
      const i0 = addPoint(pos, inward, halfD);
      const i1 = addPoint(i0, tangent, jambW);
      pushQuad(`${tag}-front`, [o0, o1, { ...o1, z: H }, { ...o0, z: H }], {
        fill: palette.railSide,
        fillOpacity: 1,
        stroke: palette.railStroke,
        strokeWidth: 0.9,
        kind: 'jamb',
      });
      pushQuad(`${tag}-side`, [o1, i1, { ...i1, z: H }, { ...o1, z: H }], {
        fill: palette.railTop,
        fillOpacity: 1,
        stroke: palette.railStroke,
        strokeWidth: 0.85,
        kind: 'jamb',
      });
    };

    const addAluminumRail = (seg: SegmentGeom, zBase: number, tag: string) => {
      const p0 = { x: seg.start.x, y: seg.start.y, z: zBase };
      const p1 = { x: seg.end.x, y: seg.end.y, z: zBase };
      const halfD = railD / 2;
      const inVec = seg.inward;

      const o0 = addPoint(p0, inVec, -halfD);
      const o1 = addPoint(p1, inVec, -halfD);
      const o1t = { ...o1, z: zBase + railH };
      const o0t = { ...o0, z: zBase + railH };
      pushQuad(`${seg.key}-${tag}-outer`, [o0, o1, o1t, o0t], {
        fill: palette.railSide,
        fillOpacity: 1,
        stroke: palette.railStroke,
        strokeWidth: 1,
        kind: 'rail',
      });

      const i0 = addPoint(p0, inVec, halfD);
      const i1 = addPoint(p1, inVec, halfD);
      const i0t = { ...i0, z: zBase + railH };
      const i1t = { ...i1, z: zBase + railH };
      pushQuad(`${seg.key}-${tag}-top`, [o0t, o1t, i1t, i0t], {
        fill: palette.railTop,
        fillOpacity: 1,
        stroke: palette.railStroke,
        strokeWidth: 0.9,
        kind: 'rail',
      });
    };

    const addLeafShoes = (
      idPrefix: string,
      p0: Vec3,
      p1: Vec3,
      glassBot: number,
      glassTop: number
    ) => {
      // Bottom leaf aluminum shoe
      pushQuad(
        `${idPrefix}-shoe-bot`,
        [
          { ...p0, z: glassBot },
          { ...p1, z: glassBot },
          { ...p1, z: glassBot + shoeH },
          { ...p0, z: glassBot + shoeH },
        ],
        {
          fill: palette.shoeFill,
          fillOpacity: 1,
          stroke: palette.shoeStroke,
          strokeWidth: 0.9,
          kind: 'shoe',
        }
      );
      // Top leaf aluminum shoe
      pushQuad(
        `${idPrefix}-shoe-top`,
        [
          { ...p0, z: glassTop - shoeH },
          { ...p1, z: glassTop - shoeH },
          { ...p1, z: glassTop },
          { ...p0, z: glassTop },
        ],
        {
          fill: palette.shoeFill,
          fillOpacity: 1,
          stroke: palette.shoeStroke,
          strokeWidth: 0.9,
          kind: 'shoe',
        }
      );
    };

    const pivotArcs: Array<{ from: Vec3; mid: Vec3; to: Vec3; key: string }> = [];
    const rollerPins: Array<{ pos: Vec3; key: string }> = [];
    const parkingStops: Array<{ pos: Vec3; key: string }> = [];

    // Left and right outer wall jambs
    if (resolvedConfig.layout === 'straight') {
      addWallJamb({ x: -0.055, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 'jamb-left');
      addWallJamb({ x: frontW, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 'jamb-right');
    } else if (resolvedConfig.layout === 'l_shape') {
      if (resolvedConfig.lateralSide === 'left') {
        addWallJamb({ x: 0, y: leftW, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, 'jamb-l-end');
        addWallJamb({ x: frontW, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 'jamb-f-end');
      } else {
        addWallJamb({ x: -0.055, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 'jamb-f-start');
        addWallJamb({ x: frontW, y: rightW, z: 0 }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 'jamb-r-end');
      }
    } else {
      addWallJamb({ x: 0, y: leftW, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, 'jamb-u-left');
      addWallJamb({ x: frontW, y: rightW, z: 0 }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 'jamb-u-right');
    }

    segGeoms.forEach((seg) => {
      addAluminumRail(seg, 0, 'bottom-rail');
      addAluminumRail(seg, H - railH, 'top-rail');

      const n = seg.sheetCount;
      const sheetW = seg.length / n;
      const glassBot = railH;
      const glassTop = H - railH;
      const gap = Math.min(0.014, sheetW * 0.045);

      const closedStartIdx = seg.openStart;
      const closedEndIdx = n - seg.openEnd;

      // Closed sliding sheets on the track
      for (let i = closedStartIdx; i < closedEndIdx; i++) {
        const s0 = i * sheetW + gap * 0.5;
        const s1 = (i + 1) * sheetW - gap * 0.5;
        const p0 = addPoint(seg.start, seg.tangent, s0);
        const p1 = addPoint(seg.start, seg.tangent, s1);

        const b0 = { ...p0, z: glassBot + shoeH };
        const b1 = { ...p1, z: glassBot + shoeH };
        const t1 = { ...b1, z: glassTop - shoeH };
        const t0 = { ...b0, z: glassTop - shoeH };

        pushQuad(`${seg.key}-closed-${i}`, [b0, b1, t1, t0], {
          fill: '#7DD3FC',
          fillOpacity: 0.42,
          stroke: '#0284C7',
          strokeWidth: 1.05,
          kind: 'glass-closed',
        });

        addLeafShoes(`${seg.key}-closed-${i}`, p0, p1, glassBot, glassTop);

        // Specular diagonal glass glare
        const gStart = s0 + (s1 - s0) * 0.2;
        const gEnd = s0 + (s1 - s0) * 0.46;
        const gb0 = { ...addPoint(seg.start, seg.tangent, gStart), z: glassBot + shoeH + 0.05 };
        const gb1 = { ...addPoint(seg.start, seg.tangent, gEnd), z: glassBot + shoeH + 0.05 };
        const gt1 = {
          ...addPoint(seg.start, seg.tangent, Math.min(s1 - 0.02, gEnd + 0.1)),
          z: glassTop - shoeH - 0.05,
        };
        const gt0 = {
          ...addPoint(seg.start, seg.tangent, Math.min(s1 - 0.05, gStart + 0.1)),
          z: glassTop - shoeH - 0.05,
        };
        pushQuad(`${seg.key}-glare-${i}`, [gb0, gb1, gt1, gt0], {
          fill: '#E0F2FE',
          fillOpacity: 0.36,
          stroke: 'none',
          strokeWidth: 0,
          kind: 'glare',
        });
      }

      // Open sheets pivoted 90° inward (toward interior/viewer on straight view)
      const leafDepth = Math.min(0.88, Math.max(0.42, sheetW));
      const stackSpacing = Math.min(0.115, Math.max(0.07, seg.length * 0.036));
      const openDir =
        resolvedConfig.layout === 'straight'
          ? { x: -seg.inward.x, y: -seg.inward.y, z: 0 }
          : seg.inward;

      if (seg.openStart > 0) {
        const stopDist = 0.08 + seg.openStart * stackSpacing + 0.04;
        parkingStops.push({
          key: `${seg.key}-stop-start`,
          pos: { ...addPoint(seg.start, seg.tangent, stopDist), z: H - railH * 0.5 },
        });
      }

      for (let k = 0; k < seg.openStart; k++) {
        const hingeDist = 0.075 + k * stackSpacing;
        const hingeP = addPoint(seg.start, seg.tangent, hingeDist);
        const tipP = addPoint(hingeP, openDir, leafDepth);

        const b0 = { ...hingeP, z: glassBot + shoeH };
        const b1 = { ...tipP, z: glassBot + shoeH };
        const t1 = { ...b1, z: glassTop - shoeH };
        const t0 = { ...b0, z: glassTop - shoeH };

        pushQuad(`${seg.key}-open-start-${k}`, [b0, b1, t1, t0], {
          fill: '#38BDF8',
          fillOpacity: 0.54,
          stroke: '#0369A1',
          strokeWidth: 1.25,
          kind: 'glass-open',
        });

        addLeafShoes(`${seg.key}-open-start-${k}`, hingeP, tipP, glassBot, glassTop);

        // Tempered green glass front vertical edge highlight (like reference!)
        const edgeOut = addPoint(tipP, seg.tangent, 0.022);
        pushQuad(
          `${seg.key}-open-start-edge-${k}`,
          [
            { ...tipP, z: glassBot + shoeH },
            { ...edgeOut, z: glassBot + shoeH },
            { ...edgeOut, z: glassTop - shoeH },
            { ...tipP, z: glassTop - shoeH },
          ],
          {
            fill: '#10B981',
            fillOpacity: 0.65,
            stroke: '#059669',
            strokeWidth: 0.7,
            kind: 'glass-edge',
          }
        );

        // Roller bearing wheel at top tip/pivot
        rollerPins.push({
          key: `${seg.key}-roller-start-${k}`,
          pos: { ...addPoint(tipP, openDir, -0.04), z: glassTop + 0.035 },
        });

        if (k === seg.openStart - 1) {
          const arcR = Math.min(leafDepth * 0.72, 0.45);
          pivotArcs.push({
            key: `${seg.key}-arc-start`,
            from: addPoint(hingeP, seg.tangent, arcR),
            mid: addPoint(
              addPoint(hingeP, seg.tangent, arcR * 0.68),
              openDir,
              arcR * 0.68
            ),
            to: addPoint(hingeP, openDir, arcR),
          });
        }
      }

      if (seg.openEnd > 0) {
        const stopDist = seg.length - (0.08 + seg.openEnd * stackSpacing + 0.04);
        parkingStops.push({
          key: `${seg.key}-stop-end`,
          pos: { ...addPoint(seg.start, seg.tangent, stopDist), z: H - railH * 0.5 },
        });
      }

      for (let k = 0; k < seg.openEnd; k++) {
        const hingeDist = seg.length - (0.075 + k * stackSpacing);
        const hingeP = addPoint(seg.start, seg.tangent, hingeDist);
        const tipP = addPoint(hingeP, openDir, leafDepth);

        const b0 = { ...hingeP, z: glassBot + shoeH };
        const b1 = { ...tipP, z: glassBot + shoeH };
        const t1 = { ...b1, z: glassTop - shoeH };
        const t0 = { ...b0, z: glassTop - shoeH };

        pushQuad(`${seg.key}-open-end-${k}`, [b0, b1, t1, t0], {
          fill: '#38BDF8',
          fillOpacity: 0.54,
          stroke: '#0369A1',
          strokeWidth: 1.25,
          kind: 'glass-open',
        });

        addLeafShoes(`${seg.key}-open-end-${k}`, hingeP, tipP, glassBot, glassTop);

        const edgeOut = addPoint(tipP, seg.tangent, -0.022);
        pushQuad(
          `${seg.key}-open-end-edge-${k}`,
          [
            { ...tipP, z: glassBot + shoeH },
            { ...edgeOut, z: glassBot + shoeH },
            { ...edgeOut, z: glassTop - shoeH },
            { ...tipP, z: glassTop - shoeH },
          ],
          {
            fill: '#10B981',
            fillOpacity: 0.65,
            stroke: '#059669',
            strokeWidth: 0.7,
            kind: 'glass-edge',
          }
        );

        rollerPins.push({
          key: `${seg.key}-roller-end-${k}`,
          pos: { ...addPoint(tipP, openDir, -0.04), z: glassTop + 0.035 },
        });

        if (k === seg.openEnd - 1) {
          const arcR = Math.min(leafDepth * 0.72, 0.45);
          pivotArcs.push({
            key: `${seg.key}-arc-end`,
            from: addPoint(hingeP, seg.tangent, -arcR),
            mid: addPoint(
              addPoint(hingeP, seg.tangent, -arcR * 0.68),
              openDir,
              arcR * 0.68
            ),
            to: addPoint(hingeP, openDir, arcR),
          });
        }
      }
    });

    // Back-to-front painter sort
    quads.sort((a, b) => {
      if (a.kind === 'slab' && b.kind !== 'slab') return -1;
      if (b.kind === 'slab' && a.kind !== 'slab') return 1;
      return b.depth - a.depth;
    });

    const allPts2: Pt2[] = [];
    const projectedQuads = quads.map((q) => {
      const p2 = q.pts.map((pt) => {
        const pr = project(pt);
        allPts2.push({ x: pr.x, y: pr.y });
        return { x: pr.x, y: pr.y };
      });
      return { ...q, p2 };
    });

    const candidateCorners: Vec3[] = [
      { x: frontW, y: 0, z: 0 },
      ...(rightW > 0 ? [{ x: frontW, y: rightW, z: 0 }] : []),
    ];
    let rightCorner = candidateCorners[0];
    let bestCornerX = project(rightCorner).x;
    for (const c of candidateCorners) {
      const px = project(c).x;
      if (px > bestCornerX) {
        bestCornerX = px;
        rightCorner = c;
      }
    }
    const hBotRaw = project({ ...rightCorner, z: 0 });
    const hTopRaw = project({ ...rightCorner, z: H });
    allPts2.push({ x: hBotRaw.x, y: hBotRaw.y }, { x: hTopRaw.x, y: hTopRaw.y });

    const minX = Math.min(...allPts2.map((p) => p.x));
    const maxX = Math.max(...allPts2.map((p) => p.x));
    const minY = Math.min(...allPts2.map((p) => p.y));
    const maxY = Math.max(...allPts2.map((p) => p.y));

    const vbW = 760;
    const vbH = 380;
    const padLeft = resolvedConfig.layout === 'straight' ? 36 : 48;
    const padRight = resolvedConfig.layout === 'straight' ? 96 : 104;
    const padTop = resolvedConfig.layout === 'straight' ? 28 : 36;
    const padBot = resolvedConfig.layout === 'straight' ? 28 : 36;
    const availW = vbW - padLeft - padRight;
    const availH = vbH - padTop - padBot;
    const spanX = Math.max(0.01, maxX - minX);
    const spanY = Math.max(0.01, maxY - minY);
    const scale = Math.min(availW / spanX, availH / spanY);
    const offsetX = padLeft + (availW - spanX * scale) / 2 - minX * scale;
    const offsetY = padTop + (availH - spanY * scale) / 2 - minY * scale;

    const toSvg = (pt: { x: number; y: number }): Pt2 => ({
      x: Math.round((pt.x * scale + offsetX) * 10) / 10,
      y: Math.round((pt.y * scale + offsetY) * 10) / 10,
    });

    const svgQuads = projectedQuads.map((q) => ({
      ...q,
      pointsStr: q.p2
        .map((p) => {
          const s = toSvg(p);
          return `${s.x},${s.y}`;
        })
        .join(' '),
    }));

    const svgArcs = pivotArcs.map((arc) => {
      const f = toSvg(project(arc.from));
      const m = toSvg(project(arc.mid));
      const t = toSvg(project(arc.to));
      return {
        key: arc.key,
        d: `M ${f.x} ${f.y} Q ${m.x} ${m.y} ${t.x} ${t.y}`,
      };
    });

    const svgRollers = rollerPins.map((r) => ({
      key: r.key,
      pt: toSvg(project(r.pos)),
    }));

    const svgStops = parkingStops.map((st) => ({
      key: st.key,
      pt: toSvg(project(st.pos)),
    }));

    const hBot = toSvg(hBotRaw);
    const hTop = toSvg(hTopRaw);
    const rightMostSvgX = Math.max(hBot.x, hTop.x, maxX * scale + offsetX);
    const hLineX = Math.min(vbW - 44, Math.round((rightMostSvgX + 20) * 10) / 10);

    return {
      vbW,
      vbH,
      svgQuads,
      svgArcs,
      svgRollers,
      svgStops,
      heightBar: {
        bot: { x: hLineX, y: hBot.y },
        top: { x: hLineX, y: hTop.y },
        label: `H: ${formatMeters(heightRaw)}`,
      },
    };
  }, [resolvedConfig, isOpenView, palette]);

  const layoutLabel =
    resolvedConfig.layout === 'straight'
      ? 'Horizontal / Reta (Frontal)'
      : resolvedConfig.layout === 'l_shape'
      ? `Em L (Frontal + Lateral ${
          resolvedConfig.lateralSide === 'left' ? 'Esquerda' : 'Direita'
        })`
      : 'Em U (Frontal + 2 Laterais)';

  const stackingLabel =
    resolvedConfig.stackingPoint === 'left'
      ? 'Esquerda'
      : resolvedConfig.stackingPoint === 'right'
      ? 'Direita'
      : 'Ambos os lados';

  return (
    <div
      data-glass-curtain-3d="true"
      data-curtain-shape={
        resolvedConfig.layout === 'l_shape'
          ? 'L'
          : resolvedConfig.layout === 'u_shape'
          ? 'U'
          : 'reta'
      }
      className={`rounded-xl border border-slate-200 bg-white overflow-hidden ${className}`}
    >
      {/* Header Strip */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-[#00A8E8] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 truncate">
              Desenho Técnico 3D — {layoutLabel}
            </div>
            <div className="text-[11px] text-slate-500">
              Acabamento {palette.label} · Recolhimento 90°: {stackingLabel}
            </div>
          </div>
        </div>

        {interactive && (
          <div className="no-print flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/80 border border-slate-200">
            <button
              type="button"
              data-curtain-toggle-open="true"
              onClick={() => setIsOpenView(true)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                isOpenView
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <RotateCw className="w-3 h-3 text-[#00A8E8]" />
              <span>Abertura 90°</span>
            </button>
            <button
              type="button"
              data-curtain-toggle-closed="true"
              onClick={() => setIsOpenView(false)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                !isOpenView
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3 h-3 text-slate-500" />
              <span>Fechada</span>
            </button>
          </div>
        )}
      </div>

      {/* 3D Perspective Technical SVG */}
      <div className="relative bg-gradient-to-b from-slate-50 via-white to-cyan-50/30">
        <svg
          viewBox={`0 0 ${scene.vbW} ${scene.vbH}`}
          role="img"
          aria-label={`Diagrama em perspectiva 3D da Cortina de Vidro formato ${layoutLabel} com ${summary.totalSheetCount} folhas e ${formatMeters(summary.totalLinearWidthMeters)} lineares`}
          className={`w-full h-auto block ${
            compact ? 'max-h-[260px]' : 'max-h-[340px]'
          }`}
        >
          <defs>
            <pattern
              id="fg-blueprint-grid"
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="0.6"
                strokeOpacity="0.55"
              />
            </pattern>
            <filter id="fg-label-shadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#0F172A" floodOpacity="0.08" />
            </filter>
          </defs>

          <rect width={scene.vbW} height={scene.vbH} fill="url(#fg-blueprint-grid)" />

          {/* 3D Sorted Quads */}
          {scene.svgQuads.map((q) => (
            <polygon
              key={q.id}
              data-curtain-kind={q.kind}
              points={q.pointsStr}
              fill={q.fill}
              fillOpacity={q.fillOpacity ?? 1}
              stroke={q.stroke}
              strokeWidth={q.strokeWidth ?? 1}
              strokeLinejoin="round"
            />
          ))}

          {/* Track Parking Catch Blocks */}
          {scene.svgStops.map((st) => (
            <rect
              key={st.key}
              x={st.pt.x - 5}
              y={st.pt.y - 4}
              width="10"
              height="11"
              rx="2"
              fill="#0F172A"
              stroke="#334155"
              strokeWidth="0.8"
            />
          ))}

          {/* Top Roller Bearing Wheels on Open Pivoted Sheets */}
          {scene.svgRollers.map((r) => (
            <g key={r.key}>
              <ellipse
                cx={r.pt.x}
                cy={r.pt.y - 4}
                rx="6"
                ry="2.8"
                fill="#1E293B"
                stroke="#0F172A"
                strokeWidth="0.8"
              />
              <ellipse
                cx={r.pt.x}
                cy={r.pt.y - 7.5}
                rx="6"
                ry="2.5"
                fill="#334155"
                stroke="#0F172A"
                strokeWidth="0.8"
              />
            </g>
          ))}

          {/* 90° Swing Arc Indicators */}
          {scene.svgArcs.map((arc) => (
            <path
              key={arc.key}
              d={arc.d}
              fill="none"
              stroke="#00A8E8"
              strokeWidth="1.6"
              strokeDasharray="4 3"
            />
          ))}

          {/* Height Dimension Indicator */}
          <g>
            <line
              x1={scene.heightBar.bot.x}
              y1={scene.heightBar.bot.y}
              x2={scene.heightBar.top.x}
              y2={scene.heightBar.top.y}
              stroke="#475569"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
            <circle cx={scene.heightBar.bot.x} cy={scene.heightBar.bot.y} r="2.5" fill="#00A8E8" />
            <circle cx={scene.heightBar.top.x} cy={scene.heightBar.top.y} r="2.5" fill="#00A8E8" />
            <rect
              x={scene.heightBar.top.x - 36}
              y={Math.max(8, (scene.heightBar.bot.y + scene.heightBar.top.y) / 2 - 11)}
              width="72"
              height="22"
              rx="6"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1"
              filter="url(#fg-label-shadow)"
            />
            <text
              x={scene.heightBar.top.x}
              y={Math.max(23, (scene.heightBar.bot.y + scene.heightBar.top.y) / 2 + 4)}
              textAnchor="middle"
              fill="#0F172A"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >
              {scene.heightBar.label}
            </text>
          </g>
        </svg>
      </div>

      {/* Segment Labels + Estimated Individual Sheet Size Below the 3D Drawing */}
      <div
        data-curtain-segments-bar="true"
        className={`px-4 py-3 bg-slate-50/90 border-t border-slate-200 grid gap-2.5 ${
          summary.sides.length === 1
            ? 'grid-cols-1'
            : summary.sides.length === 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : 'grid-cols-1 sm:grid-cols-3'
        }`}
      >
        {summary.sides.map((side) => {
          const est = formatEstimatedSheetDimensions(
            side.widthMeters,
            side.sheetCount,
            summary.heightMeters
          );
          return (
            <div
              key={side.sideKey}
              data-curtain-segment-label={side.sideKey}
              className="px-3 py-2 rounded-lg bg-white border border-slate-200 flex flex-col gap-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <span className="text-[11px] font-bold text-slate-900 whitespace-nowrap">
                  {side.label}
                </span>
                <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatMeters(side.widthMeters)} · {side.sheetCount}{' '}
                  {side.sheetCount === 1 ? 'vidro' : 'vidros'}
                </span>
              </div>
              <div className="text-[11px] text-[#0077A8] font-medium flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                <span className="whitespace-nowrap">Est. por folha:</span>
                <strong
                  data-estimated-sheet-size={side.sideKey}
                  className="font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap"
                >
                  {est.dimensionsText}
                </strong>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Linear & Total Summary Strip */}
      <div className="px-4 py-2 bg-slate-100/70 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            Largura Linear Total:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {formatMeters(summary.totalLinearWidthMeters)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Altura:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {formatMeters(summary.heightMeters)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Total:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {summary.totalSheetCount}{' '}
              {summary.totalSheetCount === 1 ? 'folha' : 'folhas'}
            </strong>
          </span>
        </div>
        <span className="text-[#0077A8] font-medium">
          {isOpenView
            ? 'Folhas pivotantes abertas a 90° no ponto de recolhimento'
            : 'Visualização com todas as folhas fechadas'}
        </span>
      </div>
    </div>
  );
};
