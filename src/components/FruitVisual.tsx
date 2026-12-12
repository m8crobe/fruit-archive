interface FruitVisualProps {
  slug: string;
  nameKo: string;
  heroImagePath?: string | null;
  isAiGenerated?: boolean;
  height?: number;
}

interface PaletteSpec {
  bg: string;
  rind: string;
  flesh: string;
  core: string;
  seed: string;
  shape: "kiwi" | "apple" | "strawberry" | "peach" | "citrus" | "grape";
}

const FRUIT_PALETTES: Record<string, PaletteSpec> = {
  "rubyred-kiwi": {
    bg: "#F8ECEE",
    rind: "#7C5B44",
    flesh: "#C83E58",
    core: "#F3D6DB",
    seed: "#2E1E24",
    shape: "kiwi",
  },
  "haegeum-gold-kiwi": {
    bg: "#F9F3DF",
    rind: "#8D6A43",
    flesh: "#E5B93A",
    core: "#FBF1C7",
    seed: "#3B2D1F",
    shape: "kiwi",
  },
  "gamhwang-kiwi": {
    bg: "#F8F0D8",
    rind: "#826139",
    flesh: "#DCA326",
    core: "#FAF0C8",
    seed: "#35261A",
    shape: "kiwi",
  },
  "envy-apple": {
    bg: "#F9ECE9",
    rind: "#A62E2E",
    flesh: "#FAF3E0",
    core: "#EFE2C4",
    seed: "#5C3A21",
    shape: "apple",
  },
  "geumsil-strawberry": {
    bg: "#FAECEE",
    rind: "#C93545",
    flesh: "#E46A73",
    core: "#FADCE0",
    seed: "#F5D28B",
    shape: "strawberry",
  },
  "mannyeonseol-strawberry": {
    bg: "#F7F1F2",
    rind: "#EFE1E4",
    flesh: "#F9F4F5",
    core: "#FFFFFF",
    seed: "#B94A5B",
    shape: "strawberry",
  },
  "kingsberry-strawberry": {
    bg: "#F9EAEB",
    rind: "#B42736",
    flesh: "#DC5B68",
    core: "#F8D7DA",
    seed: "#F2C97D",
    shape: "strawberry",
  },
  "sinbi-peach": {
    bg: "#FBF0EC",
    rind: "#DC6A5B",
    flesh: "#FBF7F0",
    core: "#E4B7AA",
    seed: "#9E5E4B",
    shape: "peach",
  },
  "redhyang-kanpei": {
    bg: "#FBF1E6",
    rind: "#D96627",
    flesh: "#F08C34",
    core: "#FCE5C6",
    seed: "#FFF4E3",
    shape: "citrus",
  },
  "shine-muscat": {
    bg: "#EEF4E6",
    rind: "#7FA942",
    flesh: "#A6C968",
    core: "#DCEBBE",
    seed: "#5D7E2E",
    shape: "grape",
  },
};

const DEFAULT_PALETTE: PaletteSpec = {
  bg: "#F2EFE8",
  rind: "#6D7B63",
  flesh: "#98AA88",
  core: "#E4ECDC",
  seed: "#394235",
  shape: "kiwi",
};

/**
 * 과일 도감 비주얼 컴포넌트
 * - 저작권 검증된 실물 사진(heroImagePath)이 있으면 실제 사진을 우선 표시한다.
 * - AI 생성 이미지인 경우 실제 품종 사진과 혼동되지 않도록 명시 배지를 붙인다.
 * - 실물 사진 확보 전에는 과일 고유 색과 단면 특징을 담은 미니멀 보태니컬 단면 일러스트로 정직하게 표기한다.
 */
export function FruitVisual({
  slug,
  nameKo,
  heroImagePath,
  isAiGenerated = false,
  height = 200,
}: FruitVisualProps) {
  if (heroImagePath) {
    return (
      <div
        style={{
          position: "relative",
          height,
          backgroundColor: "#F3EDE2",
          overflow: "hidden",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={heroImagePath}
          alt={nameKo}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
        {isAiGenerated && (
          <span
            style={{
              position: "absolute",
              bottom: 10,
              right: 10,
              padding: "3px 8px",
              borderRadius: 6,
              backgroundColor: "rgba(31, 36, 33, 0.78)",
              color: "#FFFFFF",
              fontSize: 11,
            }}
          >
            AI 참고 이미지 (실물 사진 아님)
          </span>
        )}
      </div>
    );
  }

  const p = FRUIT_PALETTES[slug] ?? DEFAULT_PALETTE;

  return (
    <div
      style={{
        position: "relative",
        height,
        backgroundColor: p.bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
      aria-label={`${nameKo} 단면 보태니컬 일러스트`}
    >
      <svg width={132} height={132} viewBox="0 0 140 140" role="img" aria-hidden="true">
        {p.shape === "kiwi" && (
          <g>
            <ellipse cx="70" cy="70" rx="50" ry="56" fill={p.rind} />
            <ellipse cx="70" cy="70" rx="44" ry="50" fill={p.flesh} />
            <ellipse cx="70" cy="70" rx="16" ry="22" fill={p.core} />
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x = 70 + Math.cos(rad) * 26;
              const y = 70 + Math.sin(rad) * 31;
              return <circle key={deg} cx={x} cy={y} r="2.2" fill={p.seed} />;
            })}
          </g>
        )}

        {p.shape === "apple" && (
          <g>
            <path d="M70 28 C52 16, 20 30, 24 68 C27 102, 50 122, 70 114 C90 122, 113 102, 116 68 C120 30, 88 16, 70 28 Z" fill={p.rind} />
            <path d="M70 35 C56 26, 30 37, 33 68 C36 96, 54 113, 70 106 C86 113, 104 96, 107 68 C110 37, 84 26, 70 35 Z" fill={p.flesh} />
            <ellipse cx="62" cy="72" rx="4" ry="7" transform="rotate(-18 62 72)" fill={p.seed} />
            <ellipse cx="78" cy="72" rx="4" ry="7" transform="rotate(18 78 72)" fill={p.seed} />
            <path d="M70 28 L74 13" stroke="#5C3A21" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        )}

        {p.shape === "strawberry" && (
          <g>
            <path
              d="M70 122 C44 108, 28 78, 34 52 C38 35, 54 30, 70 34 C86 30, 102 35, 106 52 C112 78, 96 108, 70 122 Z"
              fill={p.rind}
              stroke={p.seed}
              strokeWidth="1.2"
              strokeOpacity="0.3"
            />
            <path
              d="M70 108 C54 96, 44 76, 48 58 C51 47, 60 44, 70 47 C80 44, 89 47, 92 58 C96 76, 86 96, 70 108 Z"
              fill={p.flesh}
            />
            <ellipse cx="70" cy="74" rx="11" ry="17" fill={p.core} />
            <path d="M52 34 L70 22 L88 34 L77 37 L70 29 L63 37 Z" fill="#4C7A43" />
            {[
              [48, 54],
              [92, 54],
              [45, 72],
              [95, 72],
              [55, 92],
              [85, 92],
              [70, 105],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="2.1" fill={p.seed} />
            ))}
          </g>
        )}

        {p.shape === "peach" && (
          <g>
            <circle cx="70" cy="72" r="48" fill={p.rind} />
            <circle cx="70" cy="72" r="42" fill={p.flesh} />
            <ellipse cx="70" cy="72" rx="15" ry="20" fill={p.core} />
            <ellipse cx="70" cy="72" rx="9" ry="13" fill={p.seed} />
          </g>
        )}

        {p.shape === "citrus" && (
          <g>
            <circle cx="70" cy="70" r="50" fill={p.rind} />
            <circle cx="70" cy="70" r="43" fill={p.core} />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <path
                key={deg}
                d="M70 70 L70 31 A39 39 0 0 1 95 40 Z"
                fill={p.flesh}
                transform={`rotate(${deg} 70 70)`}
              />
            ))}
            <circle cx="70" cy="70" r="7" fill={p.core} />
          </g>
        )}

        {p.shape === "grape" && (
          <g>
            <path d="M70 18 L70 36" stroke="#5D7E2E" strokeWidth="3.5" strokeLinecap="round" />
            {[
              [54, 48],
              [70, 46],
              [86, 48],
              [48, 66],
              [63, 66],
              [78, 66],
              [92, 66],
              [56, 84],
              [70, 84],
              [84, 84],
              [63, 101],
              [77, 101],
              [70, 116],
            ].map(([cx, cy], idx) => (
              <g key={idx}>
                <circle cx={cx} cy={cy} r="12.5" fill={p.rind} />
                <circle cx={cx - 3} cy={cy - 3} r="4.5" fill={p.core} opacity="0.65" />
              </g>
            ))}
          </g>
        )}
      </svg>

      <span
        style={{
          position: "absolute",
          bottom: 10,
          right: 12,
          fontSize: 11,
          color: "#6C6A61",
          backgroundColor: "rgba(255, 255, 255, 0.78)",
          padding: "2px 8px",
          borderRadius: 999,
        }}
      >
        단면 일러스트 · 실물 사진 검증 중
      </span>
    </div>
  );
}
