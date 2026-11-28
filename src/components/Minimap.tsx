import type { MinimapSnapshot } from '../game/types';

interface MinimapProps {
  minimap: MinimapSnapshot;
  headerLabel: string;
}

const MAP_W = 152;
const MAP_H = 114;
const PAD = 8;
const INNER_W = MAP_W - PAD * 2;
const INNER_H = MAP_H - PAD * 2;

export function Minimap({ minimap, headerLabel }: MinimapProps) {
  const px = PAD + minimap.playerX * INNER_W;
  const py = PAD + minimap.playerZ * INNER_H;
  // aimAngle = Math.PI points North (-z = up), 0 points South (+z = down)
  const aimDeg = 180 - (minimap.aimAngle * 180) / Math.PI;

  return (
    <div
      data-testid="tactical-minimap"
      className="flex flex-col rounded-lg bg-[#0d1626]/92 border border-[#d4af68]/55 shadow-[0_8px_22px_rgba(8,14,26,0.5)] overflow-hidden"
    >
      <div className="flex items-center justify-between px-2.5 py-1 bg-[#09111f] border-b border-slate-700/80">
        <span className="font-hud-mono text-[10px] font-bold tracking-wider text-amber-200 uppercase truncate">
          {headerLabel}
        </span>
        <span className="font-hud-mono text-[9px] font-bold text-slate-400">N ▲</span>
      </div>

      <svg
        width={MAP_W}
        height={MAP_H}
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        className="block"
        aria-label="실시간 방 미니맵"
      >
        {/* Arena Background */}
        <rect
          x={PAD}
          y={PAD}
          width={INNER_W}
          height={INNER_H}
          rx="3"
          fill="#101c30"
          stroke={minimap.biomeAccent}
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />

        {/* Subtle Tactical Grid */}
        <line
          x1={PAD + INNER_W * 0.5}
          y1={PAD}
          x2={PAD + INNER_W * 0.5}
          y2={PAD + INNER_H}
          stroke="#334155"
          strokeOpacity="0.32"
          strokeWidth="0.7"
          strokeDasharray="2 3"
        />
        <line
          x1={PAD}
          y1={PAD + INNER_H * 0.5}
          x2={PAD + INNER_W}
          y2={PAD + INNER_H * 0.5}
          stroke="#334155"
          strokeOpacity="0.32"
          strokeWidth="0.7"
          strokeDasharray="2 3"
        />

        {/* North Exit Doors */}
        {minimap.doors.map((d) => {
          const dx = PAD + d.x * INNER_W;
          const dy = PAD;
          return (
            <g key={`mm-door-${d.index}`}>
              {d.unlocked && d.isFloorPortal && (
                <rect
                  x={dx - 11}
                  y={dy - 4}
                  width={22}
                  height={7}
                  rx="2"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                />
              )}
              <rect
                x={dx - 8}
                y={dy - 2.5}
                width={16}
                height={5}
                rx="1.2"
                fill={d.unlocked ? d.color : '#475569'}
                stroke="#09111f"
                strokeWidth="0.8"
              />
            </g>
          );
        })}

        {/* Arena Entities: Cover, Hazards, Gimmicks, Rewards, Enemies */}
        {minimap.entities.map((ent) => {
          const ex = PAD + ent.x * INNER_W;
          const ey = PAD + ent.z * INNER_H;

          if (ent.kind === 'pillar') {
            return (
              <rect
                key={ent.id}
                x={ex - 3}
                y={ey - 3}
                width={6}
                height={6}
                rx="1"
                fill="#475569"
                stroke="#1e293b"
                strokeWidth="0.8"
              />
            );
          }

          if (ent.kind === 'hazard_idle' || ent.kind === 'hazard_warn' || ent.kind === 'hazard_active') {
            const stroke =
              ent.active === false
                ? '#38bdf8'
                : ent.kind === 'hazard_active'
                  ? '#ef4444'
                  : ent.kind === 'hazard_warn'
                    ? '#fbbf24'
                    : '#64748b';
            const fill =
              ent.active === false
                ? 'rgba(56,189,248,0.12)'
                : ent.kind === 'hazard_active'
                  ? 'rgba(239,68,68,0.45)'
                  : ent.kind === 'hazard_warn'
                    ? 'rgba(251,191,36,0.28)'
                    : 'rgba(100,116,139,0.14)';
            return (
              <circle
                key={ent.id}
                cx={ex}
                cy={ey}
                r={5.5}
                fill={fill}
                stroke={stroke}
                strokeWidth="1"
              />
            );
          }

          if (ent.kind === 'cracked_rock') {
            return (
              <polygon
                key={ent.id}
                points={`${ex},${ey - 4.2} ${ex + 4.2},${ey} ${ex},${ey + 4.2} ${ex - 4.2},${ey}`}
                fill="#eab308"
                stroke="#422006"
                strokeWidth="0.9"
              />
            );
          }

          if (ent.kind === 'explosive_crystal') {
            return (
              <polygon
                key={ent.id}
                points={`${ex},${ey - 4.5} ${ex + 4.2},${ey + 3.4} ${ex - 4.2},${ey + 3.4}`}
                fill="#f97316"
                stroke="#fef08a"
                strokeWidth="0.8"
              />
            );
          }

          if (ent.kind === 'rune_switch') {
            return (
              <polygon
                key={ent.id}
                points={`${ex},${ey - 4.4} ${ex + 4.4},${ey} ${ex},${ey + 4.4} ${ex - 4.4},${ey}`}
                fill={ent.active ? '#38bdf8' : '#475569'}
                stroke={ent.active ? '#e0f2fe' : '#1e293b'}
                strokeWidth="0.9"
              />
            );
          }

          if (ent.kind === 'hanging_structure') {
            return (
              <g key={ent.id}>
                <circle
                  cx={ex}
                  cy={ey}
                  r={5.2}
                  fill={ent.active ? 'rgba(56,189,248,0.18)' : 'rgba(100,116,139,0.12)'}
                  stroke={ent.active ? '#38bdf8' : '#64748b'}
                  strokeWidth="1"
                />
                <circle
                  cx={ex}
                  cy={ey}
                  r={1.7}
                  fill={ent.active ? '#e0f2fe' : '#64748b'}
                />
              </g>
            );
          }

          if (ent.kind === 'timed_plate') {
            return (
              <polygon
                key={ent.id}
                points={`${ex},${ey - 4.8} ${ex + 4.8},${ey} ${ex},${ey + 4.8} ${ex - 4.8},${ey}`}
                fill={ent.active ? '#10b981' : '#334155'}
                stroke={ent.active ? '#a7f3d0' : '#475569'}
                strokeWidth="1"
              />
            );
          }

          if (ent.kind === 'cracked_floor') {
            return (
              <circle
                key={ent.id}
                cx={ex}
                cy={ey}
                r={5.6}
                fill={ent.active ? 'rgba(245,158,11,0.22)' : '#020617'}
                stroke="#f59e0b"
                strokeWidth="1.1"
                strokeDasharray={ent.active ? '2 1.5' : undefined}
              />
            );
          }

          if (ent.kind === 'destructible_pillar') {
            return (
              <rect
                key={ent.id}
                x={ex - 3.6}
                y={ey - 3.6}
                width={7.2}
                height={7.2}
                rx="1"
                fill={ent.active ? '#b45309' : '#475569'}
                stroke={ent.active ? '#fde047' : '#334155'}
                strokeWidth="1"
              />
            );
          }

          if (ent.kind === 'reward') {
            return (
              <circle
                key={ent.id}
                cx={ex}
                cy={ey}
                r={4.2}
                fill="#38bdf8"
                stroke="#fef08a"
                strokeWidth="1.2"
              />
            );
          }

          if (ent.kind === 'shop') {
            return (
              <rect
                key={ent.id}
                x={ex - 3.2}
                y={ey - 3.2}
                width={6.4}
                height={6.4}
                rx="1"
                fill="#fbbf24"
                stroke="#451a03"
                strokeWidth="0.8"
              />
            );
          }

          if (ent.kind === 'boss') {
            return (
              <polygon
                key={ent.id}
                points={`${ex},${ey - 6} ${ex + 5.8},${ey} ${ex},${ey + 6} ${ex - 5.8},${ey}`}
                fill="#f97316"
                stroke="#fef08a"
                strokeWidth="1.4"
              />
            );
          }

          if (ent.kind === 'elite') {
            return (
              <polygon
                key={ent.id}
                points={`${ex},${ey - 4.6} ${ex + 4.6},${ey} ${ex},${ey + 4.6} ${ex - 4.6},${ey}`}
                fill="#ef4444"
                stroke="#fde047"
                strokeWidth="1.1"
              />
            );
          }

          // Standard enemy dot
          return (
            <circle
              key={ent.id}
              cx={ex}
              cy={ey}
              r={3}
              fill="#f43f5e"
              stroke="#0f172a"
              strokeWidth="0.8"
            />
          );
        })}

        {/* Player Directional Arrow */}
        <g transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(${aimDeg.toFixed(1)})`}>
          <polygon
            points="0,-5.4 4.2,4.2 0,2.0 -4.2,4.2"
            fill="#f8fafc"
            stroke="#0284c7"
            strokeWidth="1.2"
          />
        </g>
      </svg>

      {/* Compact Color Key */}
      <div className="flex items-center justify-between px-2 py-1 bg-[#09111f] border-t border-slate-700/70 text-[9px] font-medium text-slate-300">
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-500" />적
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-sky-400" />장검
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 rotate-45 bg-emerald-400" />쌍검
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-1.5 h-1.5 bg-amber-400" />해머
        </span>
      </div>
    </div>
  );
}
