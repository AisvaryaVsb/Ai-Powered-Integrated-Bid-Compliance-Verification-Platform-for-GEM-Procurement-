import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { MapPin } from 'lucide-react';

export interface StateDatum {
  state: string;
  tenders: number;
  bids: number;
  valueCr: number;
  vendors: number;
}

interface StateNode {
  name: string;
  code: string;
  path: string;
  cx: number;
  cy: number;
}

const INDIA_STATES: StateNode[] = [
  { name: 'Jammu & Kashmir', code: 'JK', path: 'M158,28 L192,22 L212,42 L198,68 L166,70 L148,50 Z', cx: 178, cy: 48 },
  { name: 'Himachal Pradesh', code: 'HP', path: 'M172,70 L198,68 L210,88 L186,96 L170,84 Z', cx: 188, cy: 82 },
  { name: 'Punjab', code: 'PB', path: 'M146,74 L170,72 L182,94 L162,108 L142,96 Z', cx: 162, cy: 91 },
  { name: 'Uttarakhand', code: 'UK', path: 'M198,86 L226,88 L230,110 L204,112 L190,98 Z', cx: 210, cy: 99 },
  { name: 'Haryana', code: 'HR', path: 'M158,108 L184,96 L190,122 L166,132 L152,120 Z', cx: 171, cy: 115 },
  { name: 'Delhi', code: 'DL', path: 'M179,116 L190,116 L190,127 L179,127 Z', cx: 185, cy: 121 },
  { name: 'Rajasthan', code: 'RJ', path: 'M84,132 L144,104 L166,132 L172,172 L138,196 L94,180 L76,154 Z', cx: 128, cy: 152 },
  { name: 'Uttar Pradesh', code: 'UP', path: 'M186,112 L238,112 L274,136 L268,166 L216,174 L182,150 Z', cx: 228, cy: 142 },
  { name: 'Bihar', code: 'BR', path: 'M274,138 L314,142 L316,168 L272,170 Z', cx: 294, cy: 155 },
  { name: 'Gujarat', code: 'GJ', path: 'M62,188 L112,182 L132,204 L124,234 L82,238 L58,214 Z', cx: 96, cy: 210 },
  { name: 'Madhya Pradesh', code: 'MP', path: 'M140,176 L214,172 L242,194 L224,224 L154,226 L132,204 Z', cx: 185, cy: 199 },
  { name: 'Jharkhand', code: 'JH', path: 'M270,170 L310,170 L304,202 L266,200 Z', cx: 286, cy: 186 },
  { name: 'West Bengal', code: 'WB', path: 'M312,148 L334,154 L334,206 L306,214 L304,176 Z', cx: 320, cy: 182 },
  { name: 'Assam & NE', code: 'NE', path: 'M342,126 L402,118 L414,158 L374,174 L338,154 Z', cx: 376, cy: 145 },
  { name: 'Chhattisgarh', code: 'CG', path: 'M228,198 L266,198 L262,250 L226,254 L218,224 Z', cx: 242, cy: 226 },
  { name: 'Odisha', code: 'OD', path: 'M264,202 L306,208 L292,252 L254,254 Z', cx: 278, cy: 230 },
  { name: 'Maharashtra', code: 'MH', path: 'M116,232 L198,226 L218,254 L182,292 L124,296 L110,260 Z', cx: 162, cy: 262 },
  { name: 'Telangana', code: 'TG', path: 'M192,262 L236,260 L236,300 L194,304 Z', cx: 214, cy: 282 },
  { name: 'Andhra Pradesh', code: 'AP', path: 'M200,302 L256,282 L272,306 L228,354 L198,342 Z', cx: 228, cy: 322 },
  { name: 'Karnataka', code: 'KA', path: 'M132,296 L192,296 L198,350 L166,374 L138,346 Z', cx: 164, cy: 334 },
  { name: 'Kerala', code: 'KL', path: 'M146,368 L170,374 L180,420 L160,424 Z', cx: 164, cy: 396 },
  { name: 'Tamil Nadu', code: 'TN', path: 'M172,354 L224,352 L214,412 L180,422 L172,380 Z', cx: 196, cy: 386 },
];

export function IndiaMap({
  stateData,
  selectedState,
  onSelectState,
}: {
  stateData: StateDatum[];
  selectedState: string | null;
  onSelectState: (state: string | null) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const dataMap = new Map(stateData.map((s) => [s.state, s]));

  const getFill = (name: string) => {
    const d = dataMap.get(name);
    const active = selectedState === name || hovered === name;
    if (active) return '#F8D8E8';
    if (!d || (d.tenders === 0 && d.vendors === 0)) return '#EAECEB';
    if (d.tenders >= 2 || d.bids >= 2) return '#D5EAE5';
    return '#FFE8A8';
  };

  const calloutStates = stateData
    .filter((s) => s.tenders > 0 || s.bids > 0)
    .sort((a, b) => b.bids + b.tenders - (a.bids + a.tenders))
    .slice(0, 3);

  const activeName = hovered || selectedState;
  const activeDatum = activeName ? dataMap.get(activeName) : null;

  return (
    <div className="relative w-full h-full min-h-[300px] flex items-center justify-center select-none overflow-hidden rounded-2xl bg-[#F3F5F3]/60">
      <svg viewBox="35 10 400 430" className="w-full max-h-[320px]">
        {INDIA_STATES.map((st) => {
          const d = dataMap.get(st.name);
          const hasActivity = Boolean(d && (d.tenders > 0 || d.vendors > 0));
          return (
            <g
              key={st.code}
              onMouseEnter={() => setHovered(st.name)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectState(selectedState === st.name ? null : st.name)}
              className="cursor-pointer transition-all"
            >
              <path
                d={st.path}
                fill={getFill(st.name)}
                stroke="#FFFFFF"
                strokeWidth={1.6}
                className="transition-colors duration-200"
              />
              {hasActivity && (
                <g transform={`translate(${st.cx}, ${st.cy})`}>
                  <circle r={6} fill="#FFFFFF" stroke="#202124" strokeWidth={1.5} />
                  <circle r={2.2} fill="#202124" />
                </g>
              )}
            </g>
          );
        })}
      </svg>

      <div className="absolute top-3 left-3 flex flex-col gap-1.5 pointer-events-none">
        {calloutStates.map((st, idx) => (
          <motion.div
            key={st.state}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.08 }}
            className="bg-white/95 border border-[#E5E7EB] rounded-full px-3 py-1 shadow-xs flex items-center gap-2"
          >
            <span className="w-2 h-2 rounded-full bg-[#D5EAE5] border border-[#202124]" />
            <div className="text-[11px] leading-tight">
              <span className="font-bold text-[#202124]">{st.tenders} Tenders</span>
              <span className="text-[#777777]"> · {st.state}</span>
            </div>
          </motion.div>
        ))}
      </div>

      {activeName && (
        <div className="absolute bottom-3 left-3 bg-white border border-[#E5E7EB] shadow-md rounded-2xl px-3.5 py-2.5 text-xs flex items-center gap-3 z-10">
          <MapPin className="w-4 h-4 text-[#202124] shrink-0" />
          <div>
            <p className="font-bold text-[#202124]">{activeName}</p>
            {activeDatum ? (
              <p className="text-[#777777] text-[11px]">
                {activeDatum.tenders} Tenders · {activeDatum.bids} Bids · {activeDatum.vendors} Vendors · ₹{activeDatum.valueCr} Cr
              </p>
            ) : (
              <p className="text-[#777777] text-[11px]">No active tenders recorded in this state</p>
            )}
          </div>
          {selectedState && (
            <button
              onClick={() => onSelectState(null)}
              className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-[#F3F5F3] hover:bg-[#D5EAE5] text-[#202124]"
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}
