import { verifiedPhoto } from "@/lib/verified-photos";

interface FruitVisualProps {
  slug: string;
  nameKo: string;
  categorySlug?: string | null;
  heroImagePath?: string | null;
  isAiGenerated?: boolean;
  height?: number;
}

interface PaletteSpec {
  bg: string;
  bgInner: string;
  rind: string;
  flesh: string;
  core: string;
  seed: string;
  shape: "kiwi" | "apple" | "strawberry" | "peach" | "citrus" | "grape" | "melon" | "tropical";
}

const FRUIT_PALETTES: Record<string, PaletteSpec> = {
  "rubyred-kiwi": { bg: "#FBF3F4", bgInner: "#FFFDFD", rind: "#7C5B44", flesh: "#C83E58", core: "#F6DCE1", seed: "#2E1E24", shape: "kiwi" },
  "haegeum-gold-kiwi": { bg: "#FCF7E8", bgInner: "#FFFDF7", rind: "#8D6A43", flesh: "#E5B93A", core: "#FCF4CE", seed: "#3B2D1F", shape: "kiwi" },
  "gamhwang-kiwi": { bg: "#FBF5E3", bgInner: "#FFFDF6", rind: "#826139", flesh: "#DCA326", core: "#FAF0C8", seed: "#35261A", shape: "kiwi" },
  "envy-apple": { bg: "#FCF2F0", bgInner: "#FFFDFC", rind: "#A62E2E", flesh: "#FBF5E6", core: "#EFE2C4", seed: "#5C3A21", shape: "apple" },
  "geumsil-strawberry": { bg: "#FDF2F3", bgInner: "#FFFDFD", rind: "#C93545", flesh: "#E46A73", core: "#FBE0E3", seed: "#F5D28B", shape: "strawberry" },
  "mannyeonseol-strawberry": { bg: "#FAF5F6", bgInner: "#FFFFFF", rind: "#EEDFE2", flesh: "#FAF5F6", core: "#FFFFFF", seed: "#B94A5B", shape: "strawberry" },
  "kingsberry-strawberry": { bg: "#FCF1F2", bgInner: "#FFFDFD", rind: "#B42736", flesh: "#DC5B68", core: "#F9DCDF", seed: "#F2C97D", shape: "strawberry" },
  "sinbi-peach": { bg: "#FDF4F1", bgInner: "#FFFDFC", rind: "#DC6A5B", flesh: "#FCF8F2", core: "#E7BEB2", seed: "#9E5E4B", shape: "peach" },
  "redhyang-kanpei": { bg: "#FDF5EC", bgInner: "#FFFDF9", rind: "#D96627", flesh: "#F08C34", core: "#FCE8CE", seed: "#FFF5E8", shape: "citrus" },
  "shine-muscat": { bg: "#F3F7ED", bgInner: "#FCFDF9", rind: "#7FA942", flesh: "#A6C968", core: "#E1EFC7", seed: "#5D7E2E", shape: "grape" },
};

const CATEGORY_PALETTES: Record<string, PaletteSpec> = {
  apple: { bg: "#FCF2F0", bgInner: "#FFFDFC", rind: "#B63A34", flesh: "#FAF3E0", core: "#EFE2C4", seed: "#5C3A21", shape: "apple" },
  pear: { bg: "#FAF7EC", bgInner: "#FFFDF8", rind: "#C7A35B", flesh: "#FBF8EC", core: "#EAE2C9", seed: "#6E4E2E", shape: "apple" },
  peach: { bg: "#FDF4F1", bgInner: "#FFFDFC", rind: "#E07A68", flesh: "#FDF5EC", core: "#E6BEB1", seed: "#9B5A47", shape: "peach" },
  nectarine: { bg: "#FDF1EE", bgInner: "#FFFDFB", rind: "#C9483B", flesh: "#FBE29D", core: "#E8B788", seed: "#8F4E37", shape: "peach" },
  plum: { bg: "#F9F2F7", bgInner: "#FFFDFE", rind: "#8F395C", flesh: "#F2C46D", core: "#E6A568", seed: "#7A4535", shape: "peach" },
  apricot: { bg: "#FDF6EC", bgInner: "#FFFDF9", rind: "#E69546", flesh: "#F7BE6D", core: "#E8A252", seed: "#8D5230", shape: "peach" },
  jujube: { bg: "#F9F4EE", bgInner: "#FFFDFB", rind: "#9E412D", flesh: "#F2E9CF", core: "#DDD0B0", seed: "#7C4C34", shape: "peach" },
  persimmon: { bg: "#FDF4EB", bgInner: "#FFFDF9", rind: "#D96A26", flesh: "#ED8B3A", core: "#F7BE7C", seed: "#6A3A1E", shape: "peach" },
  quince: { bg: "#FBF8E9", bgInner: "#FFFDF7", rind: "#D9B63E", flesh: "#F5E7B8", core: "#E5D29A", seed: "#6A4E2A", shape: "apple" },
  strawberry: { bg: "#FDF2F3", bgInner: "#FFFDFD", rind: "#C93545", flesh: "#E46A73", core: "#FADCE0", seed: "#F5D28B", shape: "strawberry" },
  blueberry: { bg: "#F2F4FA", bgInner: "#FDFDFF", rind: "#3F4F87", flesh: "#7C8BB8", core: "#D8DFEF", seed: "#283358", shape: "grape" },
  cherry: { bg: "#FBF0F3", bgInner: "#FFFDFD", rind: "#961E34", flesh: "#C23B53", core: "#E8B8C2", seed: "#69322C", shape: "peach" },
  raspberry: { bg: "#FDF0F4", bgInner: "#FFFDFE", rind: "#C42E5C", flesh: "#DF5C84", core: "#F7C8D7", seed: "#8A1E41", shape: "strawberry" },
  blackberry: { bg: "#F5F2F9", bgInner: "#FEFDFE", rind: "#392948", flesh: "#664C7A", core: "#D9CBE4", seed: "#251930", shape: "grape" },
  kiwi: { bg: "#F3F7ED", bgInner: "#FCFDF9", rind: "#826241", flesh: "#8EB34A", core: "#E5EFC8", seed: "#2D2A24", shape: "kiwi" },
  grape: { bg: "#F6F2F9", bgInner: "#FEFDFE", rind: "#5E3C76", flesh: "#8D6BA6", core: "#DED0EA", seed: "#3E264F", shape: "grape" },
  fig: { bg: "#F9F2F4", bgInner: "#FFFDFD", rind: "#6F3E57", flesh: "#C95264", core: "#F1D4DA", seed: "#E9C48E", shape: "kiwi" },
  mulberry: { bg: "#F5F1F8", bgInner: "#FEFDFE", rind: "#472B59", flesh: "#7B4B92", core: "#DECBE8", seed: "#2C1838", shape: "grape" },
  "korean-cherry": { bg: "#FDF2F3", bgInner: "#FFFDFD", rind: "#D43B4B", flesh: "#EE727E", core: "#FAD5D9", seed: "#8C3B30", shape: "peach" },
  mandarin: { bg: "#FDF5EA", bgInner: "#FFFDF9", rind: "#E57A25", flesh: "#F2993A", core: "#FDE7C8", seed: "#FFF5E6", shape: "citrus" },
  citrus: { bg: "#FDF5EC", bgInner: "#FFFDF9", rind: "#D96627", flesh: "#F08C34", core: "#FCE5C6", seed: "#FFF4E3", shape: "citrus" },
  orange: { bg: "#FDF4E9", bgInner: "#FFFDF8", rind: "#E07420", flesh: "#F29633", core: "#FDE6C4", seed: "#FFF4E0", shape: "citrus" },
  lemon: { bg: "#FCFBEA", bgInner: "#FFFFF8", rind: "#E0C434", flesh: "#F5E270", core: "#FCF7CF", seed: "#FFFCE8", shape: "citrus" },
  grapefruit: { bg: "#FDF2F1", bgInner: "#FFFDFC", rind: "#E38F5B", flesh: "#DE5A5E", core: "#FADBD6", seed: "#FFF3F0", shape: "citrus" },
  lime: { bg: "#F3F8ED", bgInner: "#FCFDF9", rind: "#5C9C3E", flesh: "#97C968", core: "#E0F0CA", seed: "#F4FAE8", shape: "citrus" },
  yuzu: { bg: "#FCF9E9", bgInner: "#FFFDF7", rind: "#DCB838", flesh: "#F0D86B", core: "#FBF2C6", seed: "#F7EAB2", shape: "citrus" },
  kumquat: { bg: "#FDF6EA", bgInner: "#FFFDF8", rind: "#E58A2B", flesh: "#F3AA4E", core: "#FCE7C8", seed: "#FFF4E0", shape: "citrus" },
  watermelon: { bg: "#FBF2F2", bgInner: "#FFFDFD", rind: "#387246", flesh: "#D94452", core: "#F5C2C7", seed: "#262220", shape: "melon" },
  chamoe: { bg: "#FCF8E9", bgInner: "#FFFDF7", rind: "#E3BA30", flesh: "#FBF6E2", core: "#F2E7BE", seed: "#D4B66A", shape: "melon" },
  melon: { bg: "#F4F8F0", bgInner: "#FCFDFB", rind: "#8FA876", flesh: "#CBE0A8", core: "#E9F2DA", seed: "#D8C690", shape: "melon" },
  pomegranate: { bg: "#FCF0F4", bgInner: "#FFFDFD", rind: "#B32B45", flesh: "#C93250", core: "#F5D2D9", seed: "#7A1629", shape: "kiwi" },
  maesil: { bg: "#F4F8EF", bgInner: "#FCFDF9", rind: "#7DA34B", flesh: "#B8D18A", core: "#E2ECCD", seed: "#73583B", shape: "peach" },
  aronia: { bg: "#F4F1F8", bgInner: "#FDFCFE", rind: "#352645", flesh: "#5D4273", core: "#D8CCE3", seed: "#22162E", shape: "grape" },
  cranberry: { bg: "#FCF1F2", bgInner: "#FFFDFD", rind: "#B5243A", flesh: "#D95668", core: "#F7CCD2", seed: "#7A1A28", shape: "peach" },
  mango: { bg: "#FDF7E9", bgInner: "#FFFDF7", rind: "#DE5A3B", flesh: "#F5B832", core: "#FBE59E", seed: "#D4A359", shape: "tropical" },
  banana: { bg: "#FCF9E9", bgInner: "#FFFDF7", rind: "#E0C03E", flesh: "#FAF3D4", core: "#EFE5B8", seed: "#9E844C", shape: "tropical" },
  pineapple: { bg: "#FCF8E7", bgInner: "#FFFDF7", rind: "#C98D2A", flesh: "#F4D14E", core: "#FBF0B8", seed: "#8F621E", shape: "tropical" },
  avocado: { bg: "#F3F7EE", bgInner: "#FCFDF9", rind: "#3E5734", flesh: "#BDD17A", core: "#E2EAB8", seed: "#7A4E31", shape: "peach" },
  dragonfruit: { bg: "#FCF0F5", bgInner: "#FFFDFE", rind: "#CC3573", flesh: "#F8F5F7", core: "#F2DCE7", seed: "#262326", shape: "kiwi" },
  lychee: { bg: "#FCF2F4", bgInner: "#FFFDFD", rind: "#BD3A4E", flesh: "#FAF5F5", core: "#F0DCE0", seed: "#6E3A2D", shape: "peach" },
  rambutan: { bg: "#FCF2F1", bgInner: "#FFFDFC", rind: "#C7373B", flesh: "#FAF6F2", core: "#EFE0DA", seed: "#7A4B34", shape: "peach" },
  mangosteen: { bg: "#F7F2F9", bgInner: "#FEFDFE", rind: "#5A2454", flesh: "#FAF7FA", core: "#E9DCEB", seed: "#6E4868", shape: "citrus" },
  durian: { bg: "#FAF8EB", bgInner: "#FFFDF7", rind: "#7A8C43", flesh: "#F2D46B", core: "#FAF0C5", seed: "#8A5E34", shape: "tropical" },
  passionfruit: { bg: "#F8F2F7", bgInner: "#FEFDFE", rind: "#6E305C", flesh: "#EBA82B", core: "#F9E09E", seed: "#2E211C", shape: "kiwi" },
  guava: { bg: "#F9F6F0", bgInner: "#FFFDFB", rind: "#7FA854", flesh: "#E87A88", core: "#F7CBD0", seed: "#E2C27D", shape: "kiwi" },
  papaya: { bg: "#FDF4EC", bgInner: "#FFFDF9", rind: "#8CA64B", flesh: "#E87A3A", core: "#F8CEB0", seed: "#2C2522", shape: "melon" },
  coconut: { bg: "#F8F6F2", bgInner: "#FFFDFB", rind: "#6D4C34", flesh: "#FAF9F6", core: "#E9E5DF", seed: "#523724", shape: "melon" },
  starfruit: { bg: "#FBF9E8", bgInner: "#FFFDF7", rind: "#C9C038", flesh: "#F2EA79", core: "#FAF7C5", seed: "#8A6A2C", shape: "citrus" },
  jackfruit: { bg: "#FAF7EA", bgInner: "#FFFDF7", rind: "#7D8F42", flesh: "#F2C041", core: "#FAE4A5", seed: "#8C6338", shape: "tropical" },
};

const DEFAULT_PALETTE: PaletteSpec = {
  bg: "#F8F5EE",
  bgInner: "#FFFDF9",
  rind: "#6D7B63",
  flesh: "#98AA88",
  core: "#E4ECDC",
  seed: "#394235",
  shape: "peach",
};

/**
 * 과일 도감 비주얼 컴포넌트
 * - 심플하고 먹음직스러운 밝은 스튜디오 톤 배경을 기본으로 사용합니다.
 * - 저작권·품종 일치 검증된 실물 사진(heroImagePath)을 우선 표시하며, 따뜻한 색감과 자연스러운 여백감을 유지합니다.
 * - 실물 사진 확보 전에는 부드러운 스튜디오 빛과 그림자가 담긴 보태니컬 단면 일러스트를 정직하게 표기합니다.
 */
export function FruitVisual({
  slug,
  nameKo,
  categorySlug,
  heroImagePath,
  isAiGenerated = false,
  height = 200,
}: FruitVisualProps) {
  const p =
    FRUIT_PALETTES[slug] ??
    (categorySlug ? CATEGORY_PALETTES[categorySlug] : undefined) ??
    DEFAULT_PALETTE;

  if (heroImagePath) {
    const photo = verifiedPhoto(slug, heroImagePath);
    const fitWhole = [
      "summer-king-apple", "hwasan-pear", "cheongsu-grape", "delaware-grape",
      "tsugaru-apple", "cripps-pink-apple", "mihong-peach", "kyoho-geobong-grape",
      "hongyang-red-kiwi", "red-lady-solo-papaya", "ruby-red-grapefruit",
      "hayward-green-kiwi", "eureka-lemon", "lapins-cherry", "nam-dok-mai-mango",
    ].includes(slug);
    return (
      <div
        style={{
          position: "relative",
          height,
          display: "flex",
          flexDirection: "column",
          background: `radial-gradient(circle at 50% 45%, ${p.bgInner} 0%, ${p.bg} 100%)`,
          overflow: "hidden",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={heroImagePath}
          alt={nameKo}
          loading="lazy"
          decoding="async"
          style={{
            width: "100%",
            flex: 1,
            minHeight: 0,
            objectFit: fitWhole ? "contain" : "cover",
            objectPosition: "center",
            display: "block",
            filter: photo ? "none" : "saturate(1.07) contrast(1.02) brightness(1.01)",
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            boxShadow: "inset 0 0 0 1px rgba(45, 36, 26, 0.04)",
          }}
        />
        {/* 사진 바로 옆에 저자 표시를 요청한 촬영자는 작은 카드에서도 표기한다. */}
        {photo?.author && (
          <small style={{ padding: "3px 4px", fontSize: 11, lineHeight: 1.3, textAlign: "center", color: "#514C42" }}>
            © {photo.author}
          </small>
        )}
        {isAiGenerated && (
          <span
            style={{
              position: "absolute",
              bottom: 8,
              right: 10,
              padding: "2px 8px",
              borderRadius: 999,
              backgroundColor: "rgba(255, 253, 249, 0.86)",
              border: "1px solid rgba(90, 75, 55, 0.14)",
              color: "#6A635A",
              fontSize: 10.5,
              backdropFilter: "blur(4px)",
            }}
          >
            AI 스튜디오 참고
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        position: "relative",
        height,
        background: `radial-gradient(circle at 50% 42%, ${p.bgInner} 0%, ${p.bg} 78%)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
      aria-label={`${nameKo} 단면 보태니컬 일러스트`}
    >
      <svg
        width={136}
        height={136}
        viewBox="0 0 140 140"
        role="img"
        aria-hidden="true"
        style={{ filter: "drop-shadow(0 10px 14px rgba(60, 44, 30, 0.10))" }}
      >
        {/* 은은한 바닥 그림자 */}
        <ellipse cx="70" cy="126" rx="34" ry="5" fill="rgba(75, 55, 35, 0.08)" />

        {p.shape === "kiwi" && (
          <g>
            <ellipse cx="70" cy="68" rx="48" ry="53" fill={p.rind} />
            <ellipse cx="70" cy="68" rx="42" ry="47" fill={p.flesh} />
            <ellipse cx="70" cy="68" rx="15" ry="21" fill={p.core} />
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <circle
                  key={deg}
                  cx={70 + Math.cos(rad) * 25}
                  cy={68 + Math.sin(rad) * 29}
                  r="2.1"
                  fill={p.seed}
                />
              );
            })}
            <ellipse cx="52" cy="46" rx="9" ry="5" transform="rotate(-28 52 46)" fill="#FFFFFF" opacity="0.22" />
          </g>
        )}

        {p.shape === "apple" && (
          <g>
            <path d="M70 28 C52 16, 20 30, 24 68 C27 102, 50 120, 70 112 C90 120, 113 102, 116 68 C120 30, 88 16, 70 28 Z" fill={p.rind} />
            <path d="M70 35 C56 26, 30 37, 33 68 C36 95, 54 111, 70 104 C86 111, 104 95, 107 68 C110 37, 84 26, 70 35 Z" fill={p.flesh} />
            <ellipse cx="62" cy="70" rx="3.8" ry="6.8" transform="rotate(-18 62 70)" fill={p.seed} />
            <ellipse cx="78" cy="70" rx="3.8" ry="6.8" transform="rotate(18 78 70)" fill={p.seed} />
            <path d="M70 28 L74 13" stroke="#5C3A21" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M74 19 C83 14, 92 17, 94 23 C86 26, 78 24, 74 19 Z" fill="#5E8B4A" />
          </g>
        )}

        {p.shape === "strawberry" && (
          <g>
            <path
              d="M70 118 C44 105, 29 76, 35 51 C39 35, 54 30, 70 34 C86 30, 101 35, 105 51 C111 76, 96 105, 70 118 Z"
              fill={p.rind}
            />
            <path
              d="M70 105 C55 94, 45 75, 49 58 C52 47, 60 44, 70 47 C80 44, 88 47, 91 58 C95 75, 85 94, 70 105 Z"
              fill={p.flesh}
            />
            <ellipse cx="70" cy="73" rx="10" ry="16" fill={p.core} />
            <path d="M52 34 L70 22 L88 34 L77 37 L70 29 L63 37 Z" fill="#4C7A43" />
            {[
              [48, 53], [92, 53], [46, 70], [94, 70], [56, 90], [84, 90], [70, 102],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="2.0" fill={p.seed} />
            ))}
          </g>
        )}

        {p.shape === "peach" && (
          <g>
            <circle cx="70" cy="69" r="46" fill={p.rind} />
            <circle cx="70" cy="69" r="40" fill={p.flesh} />
            <ellipse cx="70" cy="69" rx="14" ry="19" fill={p.core} />
            <ellipse cx="70" cy="69" rx="8.5" ry="12.5" fill={p.seed} />
            <ellipse cx="51" cy="48" rx="9" ry="5" transform="rotate(-32 51 48)" fill="#FFFFFF" opacity="0.28" />
          </g>
        )}

        {p.shape === "citrus" && (
          <g>
            <circle cx="70" cy="68" r="48" fill={p.rind} />
            <circle cx="70" cy="68" r="41" fill={p.core} />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <path
                key={deg}
                d="M70 68 L70 30 A38 38 0 0 1 94 39 Z"
                fill={p.flesh}
                transform={`rotate(${deg} 70 68)`}
              />
            ))}
            <circle cx="70" cy="68" r="6.5" fill={p.core} />
          </g>
        )}

        {p.shape === "grape" && (
          <g>
            <path d="M70 18 L70 35" stroke="#5D7E2E" strokeWidth="3.2" strokeLinecap="round" />
            {[
              [54, 46], [70, 44], [86, 46], [48, 63], [63, 63], [78, 63], [92, 63],
              [56, 80], [70, 80], [84, 80], [63, 97], [77, 97], [70, 111],
            ].map(([cx, cy], idx) => (
              <g key={idx}>
                <circle cx={cx} cy={cy} r="12" fill={p.rind} />
                <circle cx={cx - 3.2} cy={cy - 3.2} r="4.2" fill={p.core} opacity="0.7" />
              </g>
            ))}
          </g>
        )}

        {p.shape === "melon" && (
          <g>
            <path d="M22 86 A48 48 0 0 1 118 86 Z" fill={p.rind} />
            <path d="M28 86 A42 42 0 0 1 112 86 Z" fill={p.core} />
            <path d="M33 86 A37 37 0 0 1 107 86 Z" fill={p.flesh} />
            {[
              [50, 74], [62, 66], [70, 62], [78, 66], [90, 74],
            ].map(([x, y], i) => (
              <ellipse key={i} cx={x} cy={y} rx="2.3" ry="3.6" fill={p.seed} />
            ))}
          </g>
        )}

        {p.shape === "tropical" && (
          <g>
            <ellipse cx="70" cy="69" rx="40" ry="50" transform="rotate(-14 70 69)" fill={p.rind} />
            <ellipse cx="70" cy="69" rx="33" ry="43" transform="rotate(-14 70 69)" fill={p.flesh} />
            <ellipse cx="70" cy="69" rx="13" ry="25" transform="rotate(-14 70 69)" fill={p.core} />
            <ellipse cx="70" cy="69" rx="6.5" ry="17" transform="rotate(-14 70 69)" fill={p.seed} opacity="0.7" />
          </g>
        )}
      </svg>

      <span
        style={{
          position: "absolute",
          bottom: 10,
          right: 12,
          fontSize: 10.5,
          color: "#7C766C",
          backgroundColor: "rgba(255, 255, 255, 0.85)",
          padding: "2px 8px",
          borderRadius: 999,
          border: "1px solid rgba(90, 75, 55, 0.08)",
        }}
      >
        단면 일러스트 · 실사 검증 중
      </span>
    </div>
  );
}
