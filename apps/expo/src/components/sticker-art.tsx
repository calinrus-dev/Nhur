import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import type { StickerId } from "@nhur/domain";
export function StickerArt({
  id,
  size = 100,
}: {
  id: StickerId;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      {id === "ghost" ? (
        <>
          <Path
            d="M22 80V43a28 28 0 0 1 56 0v37L64 70 50 83 36 70 22 80Z"
            fill="#EEECE5"
            stroke="#8C9284"
            strokeWidth="2"
          />
          <Ellipse cx="40" cy="44" rx="4" ry="7" fill="#222522" />
          <Ellipse cx="61" cy="44" rx="4" ry="7" fill="#222522" />
          <Path
            d="M44 60q7 8 13-1"
            stroke="#222522"
            strokeWidth="3"
            fill="none"
          />
        </>
      ) : id === "orbit" ? (
        <>
          <Circle
            cx="50"
            cy="50"
            r="25"
            fill="#B7C5AC"
            stroke="#EEECE5"
            strokeWidth="2"
          />
          <G transform="rotate(-25 50 50)">
            <Ellipse
              cx="50"
              cy="50"
              rx="44"
              ry="12"
              stroke="#EEECE5"
              strokeWidth="4"
              fill="none"
            />
          </G>
          <Circle cx="42" cy="44" r="3" fill="#262A25" />
          <Circle cx="59" cy="44" r="3" fill="#262A25" />
        </>
      ) : id === "spark" ? (
        <>
          <Path
            d="m50 7 12 28 30 5-22 20 5 31-25-16-25 16 5-31L8 40l30-5L50 7Z"
            fill="#D5CAB3"
            stroke="#EEECE5"
            strokeWidth="2"
          />
          <Circle cx="40" cy="49" r="3" fill="#242421" />
          <Circle cx="59" cy="49" r="3" fill="#242421" />
          <Path
            d="M43 61q7 5 14-1"
            stroke="#242421"
            strokeWidth="2"
            fill="none"
          />
        </>
      ) : (
        <>
          <Path
            d="M20 36h50v32a15 15 0 0 1-15 15H35a15 15 0 0 1-15-15V36Zm50 4h7a13 13 0 0 1 0 26h-7"
            fill="#C1B5AA"
            stroke="#EEECE5"
            strokeWidth="3"
          />
          <Path
            d="M33 26c-8-10 8-12 0-22M51 26c-8-10 8-12 0-22"
            stroke="#EEECE5"
            strokeWidth="3"
            fill="none"
          />
          <Circle cx="35" cy="55" r="3" fill="#242421" />
          <Circle cx="54" cy="55" r="3" fill="#242421" />
          <Path
            d="M37 67q8 6 14-1"
            stroke="#242421"
            strokeWidth="2"
            fill="none"
          />
        </>
      )}
    </Svg>
  );
}
